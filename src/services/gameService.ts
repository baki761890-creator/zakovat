import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';
import {
  collectAllAcceptedAnswers,
  getGameQuestions,
  splitQuestionTranslations,
} from './questionService';
import { AppError } from '../utils/appError';
import {
  AppLanguage,
  Difficulty,
  FullQuestionTranslation,
  GameHostKey,
  GameReveal,
  GameSession,
  GameSubmission,
  MatchPlayerSummary,
  MatchRecord,
  PracticeSession,
  Room,
  RoomParticipant,
  RoundPlayerResult,
  TeamSide,
  UserProfile,
} from '../types';
import {
  calculateEloDelta,
  calculateLevelFromXp,
  evaluateAnswerLocally,
  pointsForDifficulty,
} from '../utils/zakovat';

export async function startGameFromRoom(
  room: Room,
  participants: RoomParticipant[],
  hostUid: string
): Promise<string> {
  const questions = await getGameQuestions(room.category, room.difficulty, room.questionCount);
  if (questions.length === 0) {
    throw new AppError(
      'errors.noApprovedQuestions',
      'No approved questions available to start the game.'
    );
  }

  const gameRef = doc(collection(db, 'games'));
  const gameId = gameRef.id;
  const nowMs = Date.now();
  const roundEndsAtMs = nowMs + room.questionDurationSec * 1000;

  const playerScores: Record<string, number> = {};
  const playerTeams: Record<string, TeamSide> = {};
  const playerUids: string[] = [];

  for (const p of participants) {
    playerScores[p.uid] = 0;
    playerTeams[p.uid] = p.team;
    playerUids.push(p.uid);
  }

  const first = questions[0];
  const firstSplit = splitQuestionTranslations(first.translations);
  const batch = writeBatch(db);

  batch.set(gameRef, {
    gameId,
    roomId: room.roomId,
    hostUid,
    mode: room.mode,
    format: room.format,
    status: 'active',
    phase: 'question',
    currentRoundIndex: 0,
    totalRounds: questions.length,
    questionDurationSec: room.questionDurationSec,
    roundStartedAtMs: nowMs,
    roundEndsAtMs,
    currentQuestion: {
      questionId: first.questionId,
      questionText: first.questionText,
      category: first.category,
      difficulty: first.difficulty,
      ...(first.imageURL ? { imageURL: first.imageURL } : {}),
      ...(firstSplit.questionTranslations ? { translations: firstSplit.questionTranslations } : {}),
    },
    teamScores: { A: 0, B: 0 },
    playerScores,
    playerTeams,
    playerUids,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Store host-only answer keys in protected subcollection
  questions.forEach((q, idx) => {
    const qSplit = splitQuestionTranslations(q.translations);
    const fullTranslations: Partial<Record<AppLanguage, FullQuestionTranslation>> = {};
    for (const lang of ['uz', 'ru', 'en'] as const) {
      const qt = qSplit.questionTranslations?.[lang];
      const at = qSplit.answerTranslations?.[lang];
      if (qt || at) {
        fullTranslations[lang] = {
          ...(qt?.questionText ? { questionText: qt.questionText } : {}),
          ...(at?.answer ? { answer: at.answer } : {}),
          ...(at?.acceptedAnswers ? { acceptedAnswers: at.acceptedAnswers } : {}),
          ...(at?.explanation ? { explanation: at.explanation } : {}),
        };
      }
    }
    batch.set(doc(db, 'games', gameId, 'hostKeys', String(idx)), {
      roundIndex: idx,
      questionId: q.questionId,
      questionText: q.questionText,
      category: q.category,
      difficulty: q.difficulty,
      answer: q.answer,
      acceptedAnswers: q.acceptedAnswers,
      explanation: q.explanation,
      ...(Object.keys(fullTranslations).length > 0 ? { translations: fullTranslations } : {}),
    });
  });

  batch.update(doc(db, 'rooms', room.roomId), {
    status: 'in_game',
    activeGameId: gameId,
    updatedAt: serverTimestamp(),
  });

  // Notify participants
  for (const p of participants) {
    if (p.uid !== hostUid) {
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        notificationId: notifRef.id,
        userUid: p.uid,
        senderUid: hostUid,
        type: 'game_start',
        title: 'Match Starting',
        message: `${room.name} has begun!`,
        link: `/game/${gameId}`,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return gameId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `games/${gameId}`);
  }
}

export async function submitRoundAnswer(params: {
  gameId: string;
  roundIndex: number;
  uid: string;
  username: string;
  team: TeamSide;
  answerText: string;
}): Promise<void> {
  const submissionId = `${params.roundIndex}_${params.uid}`;
  const path = `games/${params.gameId}/submissions/${submissionId}`;
  try {
    await setDoc(doc(db, 'games', params.gameId, 'submissions', submissionId), {
      submissionId,
      roundIndex: params.roundIndex,
      uid: params.uid,
      username: params.username,
      team: params.team,
      answerText: params.answerText.trim().slice(0, 200),
      submittedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function lockAndGradeRound(
  game: GameSession,
  hostKey: GameHostKey,
  submissions: GameSubmission[],
  participantsMap: Record<string, { username: string; team: TeamSide }>
): Promise<void> {
  const roundIdx = game.currentRoundIndex;
  const revealRef = doc(db, 'games', game.gameId, 'reveals', String(roundIdx));
  const revealExists = await getDoc(revealRef);
  if (revealExists.exists()) return; // Prevent duplicate scoring!

  const roundPoints = pointsForDifficulty(hostKey.difficulty);
  const subByUid = new Map<string, GameSubmission>();
  for (const sub of submissions) {
    if (sub.roundIndex === roundIdx) {
      subByUid.set(sub.uid, sub);
    }
  }

  const nextPlayerScores = { ...game.playerScores };
  const nextTeamScores = { ...game.teamScores };
  const results: RoundPlayerResult[] = [];

  for (const uid of game.playerUids) {
    const sub = subByUid.get(uid);
    const meta = participantsMap[uid] || {
      username: sub?.username || 'Player',
      team: game.playerTeams[uid] || 'A',
    };
    const submittedAnswer = sub?.answerText ?? '';
    const allAccepted = collectAllAcceptedAnswers(hostKey);
    const isCorrect = submittedAnswer
      ? evaluateAnswerLocally(submittedAnswer, hostKey.answer, allAccepted)
      : false;
    const awarded = isCorrect ? roundPoints : 0;

    if (awarded > 0) {
      nextPlayerScores[uid] = (nextPlayerScores[uid] || 0) + awarded;
      nextTeamScores[meta.team] = (nextTeamScores[meta.team] || 0) + awarded;
    }

    results.push({
      uid,
      username: meta.username,
      team: meta.team,
      submittedAnswer,
      isCorrect,
      pointsAwarded: awarded,
    });
  }

  const revealSplit = splitQuestionTranslations(hostKey.translations);
  const batch = writeBatch(db);
  batch.set(revealRef, {
    roundIndex: roundIdx,
    questionId: hostKey.questionId,
    answer: hostKey.answer,
    explanation: hostKey.explanation,
    ...(revealSplit.answerTranslations ? { translations: revealSplit.answerTranslations } : {}),
    results,
    revealedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'games', game.gameId), {
    phase: 'reveal',
    playerScores: nextPlayerScores,
    teamScores: nextTeamScores,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${game.gameId}`);
  }
}

export async function advanceRoundOrFinish(
  game: GameSession,
  hostKeys: GameHostKey[],
  participants: RoomParticipant[]
): Promise<void> {
  const nextIndex = game.currentRoundIndex + 1;
  const gameRef = doc(db, 'games', game.gameId);

  if (nextIndex < game.totalRounds && hostKeys[nextIndex]) {
    const nextKey = hostKeys[nextIndex];
    const nextSplit = splitQuestionTranslations(nextKey.translations);
    const nowMs = Date.now();
    try {
      await updateDoc(gameRef, {
        phase: 'question',
        currentRoundIndex: nextIndex,
        roundStartedAtMs: nowMs,
        roundEndsAtMs: nowMs + game.questionDurationSec * 1000,
        currentQuestion: {
          questionId: nextKey.questionId,
          questionText: nextKey.questionText,
          category: nextKey.category,
          difficulty: nextKey.difficulty,
          ...(nextSplit.questionTranslations ? { translations: nextSplit.questionTranslations } : {}),
        },
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `games/${game.gameId}`);
    }
  }

  // Finish game and create MatchRecord
  const teamAScore = game.teamScores.A || 0;
  const teamBScore = game.teamScores.B || 0;
  const winner: 'A' | 'B' | 'draw' =
    teamAScore > teamBScore ? 'A' : teamBScore > teamAScore ? 'B' : 'draw';

  const teamARatings = participants.filter((p) => p.team === 'A').map((p) => p.rating);
  const teamBRatings = participants.filter((p) => p.team === 'B').map((p) => p.rating);
  const avgA = teamARatings.length
    ? teamARatings.reduce((s, v) => s + v, 0) / teamARatings.length
    : 1200;
  const avgB = teamBRatings.length
    ? teamBRatings.reduce((s, v) => s + v, 0) / teamBRatings.length
    : 1200;

  const ratingChanges: Record<string, number> = {};
  const playerSummaries: MatchPlayerSummary[] = [];

  for (const uid of game.playerUids) {
    const p = participants.find((item) => item.uid === uid);
    const team = game.playerTeams[uid] || p?.team || 'A';
    const currentRating = p?.rating ?? 1200;
    const oppAvg = team === 'A' ? avgB : avgA;
    const outcome: 1 | 0.5 | 0 =
      winner === 'draw' ? 0.5 : winner === team ? 1 : 0;
    const delta =
      game.playerUids.length >= 2
        ? calculateEloDelta(currentRating, oppAvg, outcome, game.mode === 'ranked_1v1' ? 32 : 20)
        : 0;

    ratingChanges[uid] = delta;
    playerSummaries.push({
      uid,
      username: p?.username || 'Player',
      displayName: p?.displayName || p?.username || 'Player',
      photoURL: p?.photoURL || '',
      team,
      score: game.playerScores[uid] || 0,
      ratingBefore: currentRating,
      ratingDelta: delta,
    });
  }

  const createdMs = game.createdAt?.toMillis ? game.createdAt.toMillis() : Date.now() - 60000;
  const durationSec = Math.max(10, Math.round((Date.now() - createdMs) / 1000));

  const batch = writeBatch(db);
  batch.update(gameRef, {
    status: 'finished',
    phase: 'finished',
    finishedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'rooms', game.roomId), {
    status: 'finished',
    updatedAt: serverTimestamp(),
  });

  // Use deterministic matchId = gameId to prevent duplicate match records
  batch.set(doc(db, 'matches', game.gameId), {
    matchId: game.gameId,
    gameId: game.gameId,
    mode: game.mode,
    format: game.format,
    playerUids: game.playerUids,
    teamAScore,
    teamBScore,
    winner,
    ratingChanges,
    playerSummaries,
    durationSec,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${game.gameId}`);
  }
}

export async function applyOwnMatchStats(
  profile: UserProfile,
  match: MatchRecord
): Promise<void> {
  // Check idempotency via local marker doc or simple client guard? Better: check userAchievements/matchMarker or localStorage + rating bounds
  const summary = match.playerSummaries.find((s) => s.uid === profile.uid);
  if (!summary) return;

  const isWin = match.winner === summary.team;
  const isDraw = match.winner === 'draw';
  const isLoss = !isWin && !isDraw;

  const pointsEarned = Math.min(550, Math.max(0, summary.score));
  const xpEarned = isWin ? 120 : isDraw ? 70 : 40;
  const newXp = profile.experience + xpEarned;
  const { level } = calculateLevelFromXp(newXp);
  const newRating = Math.min(5000, Math.max(100, profile.rating + summary.ratingDelta));

  const updatedAchievements = [...profile.achievements];
  const newlyUnlocked: string[] = [];
  if (isWin && !updatedAchievements.includes('first_victory')) {
    updatedAchievements.push('first_victory');
    newlyUnlocked.push('first_victory');
  }
  if (profile.totalGames + 1 >= 10 && !updatedAchievements.includes('ten_matches')) {
    updatedAchievements.push('ten_matches');
    newlyUnlocked.push('ten_matches');
  }
  if (newRating >= 1400 && !updatedAchievements.includes('rating_1400')) {
    updatedAchievements.push('rating_1400');
    newlyUnlocked.push('rating_1400');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', profile.uid), {
    totalGames: profile.totalGames + 1,
    wins: profile.wins + (isWin ? 1 : 0),
    losses: profile.losses + (isLoss ? 1 : 0),
    draws: profile.draws + (isDraw ? 1 : 0),
    totalPoints: profile.totalPoints + pointsEarned,
    weeklyPoints: profile.weeklyPoints + pointsEarned,
    monthlyPoints: profile.monthlyPoints + pointsEarned,
    rating: newRating,
    experience: newXp,
    level,
    achievements: updatedAchievements.slice(0, 50),
    updatedAt: serverTimestamp(),
  });

  for (const achId of newlyUnlocked) {
    const id = `${profile.uid}_${achId}`;
    batch.set(doc(db, 'userAchievements', id), {
      id,
      userUid: profile.uid,
      achievementId: achId,
      unlockedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export async function savePracticeSession(
  profile: UserProfile,
  params: {
    difficulty: Difficulty;
    category: string;
    totalQuestions: number;
    playerScore: number;
    botScore: number;
    winner: 'player' | 'bot' | 'draw';
    usedAiProvider: boolean;
  }
): Promise<string> {
  const sessionRef = doc(collection(db, 'practiceSessions'));
  const sessionId = sessionRef.id;
  const xpGain = params.winner === 'player' ? 80 : 35;
  const newXp = profile.experience + xpGain;
  const { level } = calculateLevelFromXp(newXp);
  const pointsGain = Math.min(400, params.playerScore);

  const achievements = [...profile.achievements];
  if (
    params.winner === 'player' &&
    (params.difficulty === 'hard' || params.difficulty === 'expert') &&
    !achievements.includes('bot_slayer')
  ) {
    achievements.push('bot_slayer');
  }

  const batch = writeBatch(db);
  batch.set(sessionRef, {
    sessionId,
    uid: profile.uid,
    difficulty: params.difficulty,
    category: params.category,
    totalQuestions: params.totalQuestions,
    playerScore: params.playerScore,
    botScore: params.botScore,
    winner: params.winner,
    usedAiProvider: params.usedAiProvider,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    totalPoints: profile.totalPoints + pointsGain,
    weeklyPoints: profile.weeklyPoints + pointsGain,
    monthlyPoints: profile.monthlyPoints + pointsGain,
    experience: newXp,
    level,
    achievements: achievements.slice(0, 50),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `practiceSessions/${sessionId}`);
  }
}

export async function listUserMatches(uid: string, maxLimit = 30): Promise<MatchRecord[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('playerUids', 'array-contains', uid),
      orderBy('createdAt', 'desc'),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchRecord);
  } catch {
    const q = query(
      collection(db, 'matches'),
      where('playerUids', 'array-contains', uid),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchRecord);
  }
}

export async function listUserPracticeSessions(
  uid: string,
  maxLimit = 25
): Promise<PracticeSession[]> {
  try {
    const q = query(
      collection(db, 'practiceSessions'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PracticeSession);
  } catch {
    const q = query(
      collection(db, 'practiceSessions'),
      where('uid', '==', uid),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PracticeSession);
  }
}

export async function listGamesAdmin(maxLimit = 100): Promise<GameSession[]> {
  try {
    const q = query(collection(db, 'games'), orderBy('createdAt', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GameSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'games');
  }
}

export async function terminateGameAdmin(gameId: string, roomId?: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'games', gameId), {
    status: 'terminated',
    phase: 'finished',
    updatedAt: serverTimestamp(),
  });
  if (roomId) {
    batch.update(doc(db, 'rooms', roomId), {
      status: 'terminated',
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `games/${gameId}`);
  }
}

export async function fetchGameReveals(gameId: string): Promise<GameReveal[]> {
  try {
    const snap = await getDocs(collection(db, 'games', gameId, 'reveals'));
    return snap.docs
      .map((d) => d.data() as GameReveal)
      .sort((a, b) => a.roundIndex - b.roundIndex);
  } catch {
    return [];
  }
}
