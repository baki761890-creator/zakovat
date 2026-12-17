import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { collection, doc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { FiCheckCircle, FiClock, FiFlag, FiLock, FiSend, FiXCircle } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { TeamCommsPanel } from '../../components/game/TeamCommsPanel';
import { useAuth } from '../../context/AuthContext';
import { useSoundEffects } from '../../hooks/useSoundEffects';
import { useTranslation } from '../../hooks/useTranslation';
import { db } from '../../services/firebase';
import {
  advanceRoundOrFinish,
  lockAndGradeRound,
  submitRoundAnswer,
} from '../../services/gameService';
import {
  getLocalizedAnswerFields,
  getLocalizedQuestionText,
  reportQuestion,
} from '../../services/questionService';
import {
  GameHostKey,
  GameReveal,
  GameSession,
  GameSubmission,
  Room,
  RoomParticipant,
} from '../../types';

type ReportReasonKey = 'ambiguous' | 'factual' | 'inappropriate';

export function GameplayPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { playCorrect, playIncorrect, playStart, playTick } = useSoundEffects();
  const { language, t, formatError, tCategory, tDifficulty } = useTranslation();

  const [game, setGame] = useState<GameSession | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [hostKeys, setHostKeys] = useState<GameHostKey[]>([]);
  const [roundSubmissions, setRoundSubmissions] = useState<GameSubmission[]>([]);
  const [mySubmission, setMySubmission] = useState<GameSubmission | null>(null);
  const [currentReveal, setCurrentReveal] = useState<GameReveal | null>(null);

  const [answerInput, setAnswerInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [error, setError] = useState('');

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReasonKey, setReportReasonKey] = useState<ReportReasonKey>('ambiguous');
  const [reportSent, setReportSent] = useState(false);

  const gradingLockRef = useRef<number>(-1);
  const lastSoundRoundRef = useRef<number>(-1);

  // 1. Live Game Session listener
  useEffect(() => {
    if (!gameId) return;
    const unsub = onSnapshot(doc(db, 'games', gameId), (snap) => {
      if (!snap.exists()) {
        setError('gameplay.sessionNotFound');
        return;
      }
      const data = snap.data() as GameSession;
      setGame(data);
      if (data.status === 'finished' || data.phase === 'finished') {
        navigate(`/results/${gameId}`, { replace: true });
      } else if (data.status === 'terminated') {
        setError('gameplay.matchTerminated');
      }
    });
    return () => unsub();
  }, [gameId, navigate]);

  // 2. Load Room Config, Participants & Host Answer Keys
  useEffect(() => {
    if (!game?.roomId || !profile?.uid) return;
    const unsubRoom = onSnapshot(doc(db, 'rooms', game.roomId), (snap) => {
      if (snap.exists()) {
        setRoom(snap.data() as Room);
      }
    });

    const unsubPart = onSnapshot(
      collection(db, 'rooms', game.roomId, 'participants'),
      (snap) => {
        setParticipants(snap.docs.map((d) => d.data() as RoomParticipant));
      }
    );

    if (game.hostUid === profile.uid && hostKeys.length === 0) {
      void getDocs(collection(db, 'games', game.gameId, 'hostKeys')).then((snap) => {
        const list = snap.docs
          .map((d) => d.data() as GameHostKey)
          .sort((a, b) => a.roundIndex - b.roundIndex);
        setHostKeys(list);
      });
    }

    return () => {
      unsubRoom();
      unsubPart();
    };
  }, [game?.roomId, game?.gameId, game?.hostUid, profile?.uid, hostKeys.length]);

  // 3. Track own submission + (for host) all submissions for current round
  useEffect(() => {
    if (!game || !profile) return;
    const subId = `${game.currentRoundIndex}_${profile.uid}`;
    setAnswerInput('');
    setMySubmission(null);
    setReportSent(false);
    setSecondsLeft(Math.max(0, Math.ceil((game.roundEndsAtMs - Date.now()) / 1000)));

    const unsubMine = onSnapshot(
      doc(db, 'games', game.gameId, 'submissions', subId),
      (snap) => {
        setMySubmission(snap.exists() ? (snap.data() as GameSubmission) : null);
      }
    );

    let unsubAll: (() => void) | undefined;
    if (game.hostUid === profile.uid) {
      const q = query(
        collection(db, 'games', game.gameId, 'submissions'),
        where('roundIndex', '==', game.currentRoundIndex)
      );
      unsubAll = onSnapshot(q, (snap) => {
        setRoundSubmissions(snap.docs.map((d) => d.data() as GameSubmission));
      });
    }

    const unsubReveal = onSnapshot(
      doc(db, 'games', game.gameId, 'reveals', String(game.currentRoundIndex)),
      (snap) => {
        setCurrentReveal(snap.exists() ? (snap.data() as GameReveal) : null);
      }
    );

    playStart();

    return () => {
      unsubMine();
      if (unsubAll) unsubAll();
      unsubReveal();
    };
  }, [game?.gameId, game?.currentRoundIndex, game?.hostUid, profile?.uid, playStart]);

  // 4. Countdown timer & auto-lock by host
  useEffect(() => {
    if (!game || game.phase !== 'question') return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((game.roundEndsAtMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining > 0 && remaining <= 5) {
        playTick();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 500);
    return () => clearInterval(interval);
  }, [game?.phase, game?.roundEndsAtMs, playTick]);

  // Sound feedback on reveal
  useEffect(() => {
    if (!game || !currentReveal || !profile) return;
    if (game.phase === 'reveal' && lastSoundRoundRef.current !== game.currentRoundIndex) {
      lastSoundRoundRef.current = game.currentRoundIndex;
      const myResult = currentReveal.results.find((r) => r.uid === profile.uid);
      if (myResult?.isCorrect) playCorrect();
      else playIncorrect();
    }
  }, [game, currentReveal, profile, playCorrect, playIncorrect]);

  const participantsMap = useMemo(() => {
    const map: Record<string, { username: string; team: 'A' | 'B' }> = {};
    for (const p of participants) {
      map[p.uid] = { username: p.username, team: p.team };
    }
    return map;
  }, [participants]);

  // Host auto-grades when timer hits 0 or all players have submitted
  useEffect(() => {
    if (!game || !profile || game.hostUid !== profile.uid) return;
    if (game.phase !== 'question') return;
    const key = hostKeys.find((k) => k.roundIndex === game.currentRoundIndex);
    if (!key) return;

    const allSubmitted =
      game.playerUids.length > 0 &&
      roundSubmissions.filter((s) => s.roundIndex === game.currentRoundIndex).length >=
        game.playerUids.length;
    const timerExpired = Date.now() >= game.roundEndsAtMs && secondsLeft === 0;

    if ((timerExpired || allSubmitted) && gradingLockRef.current !== game.currentRoundIndex) {
      gradingLockRef.current = game.currentRoundIndex;
      void lockAndGradeRound(game, key, roundSubmissions, participantsMap);
    }
  }, [
    game,
    profile,
    hostKeys,
    roundSubmissions,
    secondsLeft,
    participantsMap,
  ]);

  if (!game || !profile) {
    return (
      <AppLayout title={t('gameplay.fallbackTitle')}>
        <div className="space-y-4">
          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
              {error.startsWith('gameplay.') ? t(error) : error}
            </div>
          )}
          <div className="h-72 rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] animate-pulse" />
        </div>
      </AppLayout>
    );
  }

  const isHost = game.hostUid === profile.uid;
  const myParticipant = participants.find((p) => p.uid === profile.uid);
  const myTeam = myParticipant?.team || game.playerTeams[profile.uid] || 'A';
  const timerPct = Math.min(
    100,
    Math.max(0, Math.round((secondsLeft / game.questionDurationSec) * 100))
  );
  const localizedQuestionText = getLocalizedQuestionText(game.currentQuestion, language);
  const localizedReveal = currentReveal ? getLocalizedAnswerFields(currentReveal, language) : null;
  const resolvedError = error.startsWith('gameplay.') ? t(error) : error;

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerInput.trim() || mySubmission || game.phase !== 'question' || secondsLeft === 0) {
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await submitRoundAnswer({
        gameId: game.gameId,
        roundIndex: game.currentRoundIndex,
        uid: profile.uid,
        username: profile.username,
        team: myTeam,
        answerText: answerInput,
      });
    } catch (err) {
      setError(formatError(err, 'errors.submitAnswerFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualLock = async () => {
    const key = hostKeys.find((k) => k.roundIndex === game.currentRoundIndex);
    if (!key) return;
    gradingLockRef.current = game.currentRoundIndex;
    await lockAndGradeRound(game, key, roundSubmissions, participantsMap);
  };

  const handleNextRound = async () => {
    await advanceRoundOrFinish(game, hostKeys, participants);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await reportQuestion(
      profile.uid,
      game.currentQuestion.questionId,
      t(`gameplay.reportReasons.${reportReasonKey}`),
      ''
    );
    setReportSent(true);
    setTimeout(() => setReportOpen(false), 1200);
  };

  return (
    <AppLayout
      title={t('gameplay.title', {
        current: game.currentRoundIndex + 1,
        total: game.totalRounds,
      })}
    >
      <div className="flex flex-col lg:flex-row gap-6 items-start pb-20 lg:pb-0">
        <div className="flex-1 min-w-0 w-full space-y-6">
          {resolvedError && (
            <div className="rounded-xl border border-[#DC2626]/30 dark:border-rose-500/30 bg-[#DC2626]/8 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-rose-300">
              {resolvedError}
            </div>
          )}

          {/* Scoreboard HUD */}
          <div className="zk-card grid grid-cols-3 gap-4 p-5 items-center">
            <div className="min-w-0">
              <p className="text-xs font-mono font-semibold text-[#2563EB] dark:text-[#60A5FA] truncate">
                {t('comms.blueTeamTitle')}
              </p>
              <p className="text-3xl font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {game.teamScores.A ?? 0}
              </p>
            </div>

            <div className="text-center space-y-2">
              <div
                className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums ${
                  game.phase === 'question' && secondsLeft <= 5
                    ? 'text-[#DC2626] dark:text-rose-400'
                    : game.phase === 'question' && secondsLeft <= 10
                    ? 'text-[#D97706] dark:text-amber-400'
                    : 'text-[#172033] dark:text-[#F8FAFC]'
                }`}
              >
                <FiClock className="w-3.5 h-3.5" />
                <span>
                  {game.phase === 'question'
                    ? t('gameplay.secondsRemaining', { sec: secondsLeft })
                    : t('gameplay.roundClosed')}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#E2E8F0] dark:bg-[#263449] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    secondsLeft <= 5
                      ? 'bg-[#DC2626] dark:bg-rose-500'
                      : secondsLeft <= 10
                      ? 'bg-[#D97706] dark:bg-amber-400'
                      : 'bg-[#4F46E5] dark:bg-[#818CF8]'
                  }`}
                  style={{ width: `${game.phase === 'question' ? timerPct : 0}%` }}
                />
              </div>
            </div>

            <div className="text-right min-w-0">
              <p className="text-xs font-mono font-semibold text-[#DC2626] dark:text-[#F87171] truncate">
                {t('comms.redTeamTitle')}
              </p>
              <p className="text-3xl font-mono font-bold tabular-nums text-[#172033] dark:text-[#F8FAFC]">
                {game.teamScores.B ?? 0}
              </p>
            </div>
          </div>

        {/* Question Card with Subtle Round Transition */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${game.currentRoundIndex}-${game.phase}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="zk-card p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
              <span>
                {t('gameplay.questionMeta', {
                  current: game.currentRoundIndex + 1,
                  total: game.totalRounds,
                  category: tCategory(game.currentQuestion.category),
                  difficulty: tDifficulty(game.currentQuestion.difficulty),
                })}
              </span>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex items-center gap-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#D97706] dark:hover:text-amber-400 cursor-pointer transition-colors"
              >
                <FiFlag className="w-3.5 h-3.5" />
                {t('gameplay.report')}
              </button>
            </div>

            <p className="font-display font-semibold text-xl sm:text-2xl leading-relaxed text-[#172033] dark:text-[#F8FAFC]">
              {localizedQuestionText}
            </p>

            {game.phase === 'question' ? (
              <div className="space-y-4 pt-2">
                {mySubmission ? (
                  <div className="rounded-xl border border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-[#16A34A] dark:text-emerald-300 text-sm">
                      <FiLock className="w-4 h-4 shrink-0" />
                      <span>
                        {t('gameplay.answerLocked')}{' '}
                        <strong className="text-[#172033] dark:text-[#F8FAFC]">
                          {mySubmission.answerText}
                        </strong>
                      </span>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#16A34A] dark:text-emerald-400">
                      {t('gameplay.confirmed')}
                    </span>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitAnswer} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={answerInput}
                      onChange={(e) => setAnswerInput(e.target.value)}
                      placeholder={t('gameplay.answerPlaceholder')}
                      disabled={secondsLeft === 0 || submitting}
                      className="flex-1 px-4 py-3 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none focus:border-[#4F46E5] dark:focus:border-[#818CF8] transition-colors"
                    />
                    <button
                      type="submit"
                      disabled={submitting || secondsLeft === 0 || !answerInput.trim()}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                      <FiSend className="w-4 h-4" />
                      <span>{submitting ? t('common.submitting') : t('gameplay.submitAnswer')}</span>
                    </button>
                  </form>
                )}

                {isHost && (
                  <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#263449] flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <span className="font-mono tabular-nums">
                      {t('gameplay.hostControls', {
                        received: roundSubmissions.length,
                        total: game.playerUids.length,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleManualLock()}
                      className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] font-semibold cursor-pointer transition-colors"
                    >
                      {t('gameplay.closeAndGrade')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Reveal Phase */
              <div className="space-y-5 pt-2">
                {currentReveal && localizedReveal ? (
                  <>
                    <div className="rounded-xl border border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10 p-5 space-y-2">
                      <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#16A34A] dark:text-emerald-400">
                        {t('gameplay.officialAnswer')}
                      </p>
                      <p className="font-display font-bold text-xl text-[#172033] dark:text-[#F8FAFC]">
                        {localizedReveal.answer}
                      </p>
                      {localizedReveal.explanation && (
                        <p className="text-sm text-[#172033]/85 dark:text-[#F8FAFC]/85 leading-relaxed">
                          {localizedReveal.explanation}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                        {t('gameplay.roundSubmissions')}
                      </p>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {currentReveal.results.map((res) => (
                          <div
                            key={res.uid}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                              res.isCorrect
                                ? 'border-[#16A34A]/30 dark:border-emerald-500/30 bg-[#16A34A]/8 dark:bg-emerald-500/10'
                                : 'border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#172033] dark:text-[#F8FAFC] truncate">
                                @{res.username} · {t('common.teamLabel', { team: res.team })}
                              </div>
                              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                                {res.submittedAnswer || t('gameplay.noAnswerSubmitted')}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums shrink-0">
                              {res.isCorrect ? (
                                <>
                                  <FiCheckCircle className="w-4 h-4 text-[#16A34A] dark:text-emerald-400" />
                                  <span className="text-[#16A34A] dark:text-emerald-400">
                                    +{res.pointsAwarded}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <FiXCircle className="w-4 h-4 text-[#DC2626] dark:text-rose-400" />
                                  <span className="text-[#DC2626] dark:text-rose-400">0</span>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">{t('gameplay.calculating')}</p>
                )}

                {isHost && (
                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => void handleNextRound()}
                      className="px-6 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm cursor-pointer transition-colors shadow-xs"
                    >
                      {game.currentRoundIndex + 1 < game.totalRounds
                        ? t('gameplay.nextQuestion')
                        : t('gameplay.finishMatch')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        </div>

        {/* Team Private Chat & Voice Sidebar */}
        {game.roomId && (
          <TeamCommsPanel
            roomId={game.roomId}
            room={room}
            participants={participants}
            myTeam={myTeam}
            currentUser={profile}
            isHost={isHost}
            isGameView
          />
        )}
      </div>

      {/* Report Question Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1020]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="max-w-md w-full zk-card p-6 space-y-4"
          >
            <h3 className="font-display font-bold text-lg text-[#172033] dark:text-[#F8FAFC]">
              {t('gameplay.reportTitle')}
            </h3>
            {reportSent ? (
              <p className="text-sm font-medium text-[#16A34A] dark:text-emerald-400">
                {t('gameplay.reportSubmitted')}
              </p>
            ) : (
              <>
                <select
                  value={reportReasonKey}
                  onChange={(e) => setReportReasonKey(e.target.value as ReportReasonKey)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#F5F7FB] dark:bg-[#111827] text-sm text-[#172033] dark:text-[#F8FAFC]"
                >
                  <option value="ambiguous">{t('gameplay.reportReasons.ambiguous')}</option>
                  <option value="factual">{t('gameplay.reportReasons.factual')}</option>
                  <option value="inappropriate">{t('gameplay.reportReasons.inappropriate')}</option>
                </select>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#172033] dark:hover:text-[#F8FAFC] cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#D97706] hover:bg-[#B45309] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-[#0B1020] font-semibold text-xs cursor-pointer transition-colors"
                  >
                    {t('gameplay.submitReport')}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </AppLayout>
  );
}
