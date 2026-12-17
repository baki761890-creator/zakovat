import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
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
import { GAME_FORMATS } from '../constants';
import {
  GameFormat,
  GameMode,
  MatchmakingEntry,
  Room,
  RoomDifficulty,
  RoomParticipant,
  TeamSide,
  UserProfile,
} from '../types';
import { generateRoomCode } from '../utils/zakovat';
import { AppError } from '../utils/appError';

export async function createRoom(params: {
  hostProfile: UserProfile;
  name: string;
  mode: GameMode;
  format: GameFormat;
  isPrivate: boolean;
  category: string;
  difficulty: RoomDifficulty;
  questionCount: number;
  questionDurationSec: number;
}): Promise<Room> {
  const formatCfg = GAME_FORMATS.find((f) => f.value === params.format) || GAME_FORMATS[0];
  const roomRef = doc(collection(db, 'rooms'));
  const roomId = roomRef.id;
  const roomCode = generateRoomCode();
  const host = params.hostProfile;

  const rawName = params.name.trim().slice(0, 64);
  const safeName = rawName.length >= 2 ? rawName : 'Zakovat Arena';

  const batch = writeBatch(db);
  batch.set(roomRef, {
    roomId,
    roomCode,
    name: safeName,
    hostUid: host.uid,
    mode: params.mode,
    format: params.format,
    maxPlayers: formatCfg.maxPlayers,
    isPrivate: params.isPrivate,
    category: params.category,
    difficulty: params.difficulty,
    questionCount: params.questionCount,
    questionDurationSec: params.questionDurationSec,
    status: 'waiting',
    participantUids: [host.uid],
    chatEnabled: true,
    voiceEnabled: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'roomCodes', roomCode), {
    roomCode,
    roomId,
    hostUid: host.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'rooms', roomId, 'participants', host.uid), {
    uid: host.uid,
    username: host.username,
    displayName: host.displayName,
    photoURL: host.photoURL,
    rating: host.rating,
    team: 'A',
    isReady: true,
    isConnected: true,
    voiceConnected: false,
    microphoneEnabled: false,
    joinedAt: serverTimestamp(),
    lastHeartbeat: serverTimestamp(),
  });

  try {
    await batch.commit();
    const snap = await getDoc(roomRef);
    return snap.data() as Room;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinRoomById(
  roomId: string,
  profile: UserProfile,
  forcedTeam?: TeamSide
): Promise<Room> {
  const roomRef = doc(db, 'rooms', roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    throw new AppError('errors.roomNotFound', 'Room not found or has been closed.');
  }
  const room = roomSnap.data() as Room;
  if (room.status === 'finished' || room.status === 'terminated') {
    throw new AppError('errors.roomEnded', 'This room has already ended.');
  }

  const participantsSnap = await getDocs(collection(db, 'rooms', roomId, 'participants'));
  const participants = participantsSnap.docs.map((d) => d.data() as RoomParticipant);
  const alreadyJoined = participants.some((p) => p.uid === profile.uid);

  if (!alreadyJoined && participants.length >= room.maxPlayers) {
    throw new AppError('errors.roomFull', 'This room is already full.');
  }

  const batch = writeBatch(db);
  if (alreadyJoined) {
    // Reconnection support
    batch.update(doc(db, 'rooms', roomId, 'participants', profile.uid), {
      isConnected: true,
      lastHeartbeat: serverTimestamp(),
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      rating: profile.rating,
    });
  } else {
    const teamACount = participants.filter((p) => p.team === 'A').length;
    const teamBCount = participants.filter((p) => p.team === 'B').length;
    const autoTeam: TeamSide = forcedTeam || (teamACount <= teamBCount ? 'A' : 'B');

    batch.set(doc(db, 'rooms', roomId, 'participants', profile.uid), {
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      rating: profile.rating,
      team: autoTeam,
      isReady: false,
      isConnected: true,
      voiceConnected: false,
      microphoneEnabled: false,
      joinedAt: serverTimestamp(),
      lastHeartbeat: serverTimestamp(),
    });
    batch.update(roomRef, {
      participantUids: arrayUnion(profile.uid),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    const updated = await getDoc(roomRef);
    return updated.data() as Room;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function joinRoomByCode(code: string, profile: UserProfile): Promise<Room> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,8}$/.test(normalized)) {
    throw new AppError('errors.invalidRoomCode', 'Enter a valid 6-character room code.');
  }
  const codeSnap = await getDoc(doc(db, 'roomCodes', normalized));
  if (!codeSnap.exists()) {
    throw new AppError('errors.roomCodeNotFound', 'No active room matches that room code.');
  }
  const { roomId } = codeSnap.data() as { roomId: string };
  return joinRoomById(roomId, profile);
}

export async function leaveRoom(roomId: string, uid: string): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) return;
  const room = roomSnap.data() as Room;

  const roomUpdate: Record<string, unknown> = {
    participantUids: arrayRemove(uid),
    updatedAt: serverTimestamp(),
  };

  if (room.hostUid === uid && room.status === 'waiting') {
    roomUpdate.status = 'terminated';
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'rooms', roomId, 'participants', uid));
  batch.update(roomRef, roomUpdate);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function toggleReady(roomId: string, uid: string, isReady: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', uid), {
      isReady,
      isConnected: true,
      lastHeartbeat: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/participants/${uid}`);
  }
}

export async function switchTeam(roomId: string, uid: string, team: TeamSide): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', uid), {
      team,
      lastHeartbeat: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/participants/${uid}`);
  }
}

export async function hostReassignTeam(
  roomId: string,
  targetUid: string,
  team: TeamSide
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', targetUid), {
      team,
      lastHeartbeat: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/participants/${targetUid}`);
  }
}

export async function hostKickParticipant(roomId: string, targetUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'rooms', roomId, 'participants', targetUid));
  batch.update(doc(db, 'rooms', roomId), {
    participantUids: arrayRemove(targetUid),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendRoomHeartbeat(
  roomId: string,
  uid: string,
  isConnected = true
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', uid), {
      isConnected,
      lastHeartbeat: serverTimestamp(),
    });
  } catch {
    // Heartbeat failures are non-fatal
  }
}

export async function updateRoomCommunicationSettings(
  roomId: string,
  settings: { chatEnabled?: boolean; voiceEnabled?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof settings.chatEnabled === 'boolean') {
    payload.chatEnabled = settings.chatEnabled;
  }
  if (typeof settings.voiceEnabled === 'boolean') {
    payload.voiceEnabled = settings.voiceEnabled;
  }
  try {
    await updateDoc(doc(db, 'rooms', roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function updateParticipantVoiceState(
  roomId: string,
  uid: string,
  state: { voiceConnected: boolean; microphoneEnabled: boolean }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'participants', uid), {
      voiceConnected: state.voiceConnected,
      microphoneEnabled: state.voiceConnected ? state.microphoneEnabled : false,
      lastVoiceHeartbeat: serverTimestamp(),
      lastHeartbeat: serverTimestamp(),
    });
  } catch {
    // Voice presence sync failures can occur transiently when leaving/closing a room
  }
}

export async function listPublicWaitingRooms(maxLimit = 30): Promise<Room[]> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('isPrivate', '==', false),
      where('status', '==', 'waiting'),
      orderBy('createdAt', 'desc'),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Room);
  } catch {
    try {
      const q = query(
        collection(db, 'rooms'),
        where('isPrivate', '==', false),
        limit(maxLimit)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as Room)
        .filter((r) => r.status === 'waiting');
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'rooms');
    }
  }
}

export async function listAllRoomsAdmin(maxLimit = 100): Promise<Room[]> {
  try {
    const q = query(collection(db, 'rooms'), orderBy('createdAt', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Room);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rooms');
  }
}

export async function terminateRoomAdmin(roomId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'terminated',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

// -----------------------------------------------------------------------------
// 1v1 Ranked Matchmaking
// -----------------------------------------------------------------------------

export async function enterRankedMatchmaking(
  profile: UserProfile
): Promise<{ matchedRoomId: string | null }> {
  // Look for an active searching opponent
  try {
    const q = query(
      collection(db, 'matchmakingQueue'),
      where('status', '==', 'searching'),
      limit(20)
    );
    const snap = await getDocs(q);
    const candidates = snap.docs
      .map((d) => d.data() as MatchmakingEntry)
      .filter((entry) => entry.uid !== profile.uid)
      .sort((a, b) => Math.abs(a.rating - profile.rating) - Math.abs(b.rating - profile.rating));

    if (candidates.length > 0) {
      const opponent = candidates[0];
      const room = await createRoom({
        hostProfile: profile,
        name: `Ranked 1v1: ${profile.username} vs ${opponent.username}`,
        mode: 'ranked_1v1',
        format: '1x1',
        isPrivate: true,
        category: 'Mixed',
        difficulty: 'mixed',
        questionCount: 5,
        questionDurationSec: 30,
      });

      // Pair opponent into queue doc and add them to room participantUids
      await updateDoc(doc(db, 'matchmakingQueue', opponent.uid), {
        status: 'matched',
        matchedRoomId: room.roomId,
        updatedAt: serverTimestamp(),
      });

      // Notify opponent to join the matched room
      const notifRef = doc(collection(db, 'notifications'));
      await setDoc(notifRef, {
        notificationId: notifRef.id,
        userUid: opponent.uid,
        senderUid: profile.uid,
        type: 'game_start',
        title: '1v1 Ranked Match Found',
        message: `${profile.username} (${profile.rating}) matched with you! Enter the lobby now.`,
        link: `/lobby/${room.roomId}`,
        isRead: false,
        createdAt: serverTimestamp(),
      });

      return { matchedRoomId: room.roomId };
    }

    // Otherwise enqueue self
    await setDoc(doc(db, 'matchmakingQueue', profile.uid), {
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      rating: profile.rating,
      status: 'searching',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { matchedRoomId: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'matchmakingQueue');
  }
}

export async function cancelRankedMatchmaking(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchmakingQueue', uid));
  } catch {
    // Ignore if already deleted
  }
}
