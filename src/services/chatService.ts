import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';
import { TeamChatMessage, TeamSide } from '../types';
import { AppError } from '../utils/appError';

export const MAX_CHAT_MESSAGE_LENGTH = 500;
export const DEFAULT_CHAT_PAGE_SIZE = 50;

const MIN_INTERVAL_MS = 750;
const WINDOW_MS = 10_000;
const MAX_MESSAGES_PER_WINDOW = 6;

const recentSendTimestamps = new Map<string, number[]>();
const lastMessageTextByKey = new Map<string, { text: string; at: number }>();

function getMessagesCollectionPath(roomId: string, teamId: TeamSide): string {
  return `rooms/${roomId}/teamChats/${teamId}/messages`;
}

export interface ChatSubscriptionResult {
  messages: TeamChatMessage[];
  oldestSnapshot: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export function subscribeTeamChatMessages(
  roomId: string,
  teamId: TeamSide,
  pageSize: number,
  onData: (result: ChatSubscriptionResult) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = getMessagesCollectionPath(roomId, teamId);
  const q = query(
    collection(db, 'rooms', roomId, 'teamChats', teamId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  );

  return onSnapshot(
    q,
    (snap) => {
      const seen = new Set<string>();
      const docs = snap.docs;
      const items: TeamChatMessage[] = [];
      for (const d of docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        items.push(d.data() as TeamChatMessage);
      }
      // Query is descending by createdAt; reverse for chronological chat display
      items.reverse();
      onData({
        messages: items,
        oldestSnapshot: docs.length > 0 ? docs[docs.length - 1] : null,
        hasMore: docs.length >= pageSize,
      });
    },
    (error) => {
      console.error(`Team chat listener error (${path}):`, error);
      onError(error);
    }
  );
}

export async function fetchOlderTeamChatMessages(
  roomId: string,
  teamId: TeamSide,
  cursor: QueryDocumentSnapshot,
  pageSize = DEFAULT_CHAT_PAGE_SIZE
): Promise<{
  messages: TeamChatMessage[];
  oldestSnapshot: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const path = getMessagesCollectionPath(roomId, teamId);
  try {
    const q = query(
      collection(db, 'rooms', roomId, 'teamChats', teamId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const docs = snap.docs;
    const items = docs.map((d) => d.data() as TeamChatMessage).reverse();
    return {
      messages: items,
      oldestSnapshot: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore: docs.length >= pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendTeamChatMessage(params: {
  roomId: string;
  teamId: TeamSide;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
}): Promise<string> {
  const trimmed = params.text.trim();
  if (!trimmed) {
    throw new AppError('comms.emptyMessageError', 'Message cannot be empty.');
  }
  if (trimmed.length > MAX_CHAT_MESSAGE_LENGTH) {
    throw new AppError('comms.messageTooLongError', 'Message exceeds 500 characters.');
  }

  // Client-side rate limit & anti-spam guard
  const rateKey = `${params.roomId}_${params.senderId}`;
  const now = Date.now();
  const timestamps = (recentSendTimestamps.get(rateKey) || []).filter(
    (t) => now - t < WINDOW_MS
  );
  const lastAt = timestamps[timestamps.length - 1] || 0;
  if (now - lastAt < MIN_INTERVAL_MS || timestamps.length >= MAX_MESSAGES_PER_WINDOW) {
    throw new AppError('comms.rateLimitedError', 'You are sending messages too quickly.');
  }

  const prev = lastMessageTextByKey.get(rateKey);
  if (prev && prev.text === trimmed && now - prev.at < 3000) {
    throw new AppError('comms.duplicateMessageError', 'Duplicate message ignored.');
  }

  recentSendTimestamps.set(rateKey, [...timestamps, now]);
  lastMessageTextByKey.set(rateKey, { text: trimmed, at: now });

  const msgCol = collection(db, 'rooms', params.roomId, 'teamChats', params.teamId, 'messages');
  const msgRef = doc(msgCol);
  const safeName = (params.senderName || 'Scholar').trim().slice(0, 48) || 'Scholar';
  const safeAvatar = (params.senderAvatar || '').slice(0, 512);

  try {
    await setDoc(msgRef, {
      messageId: msgRef.id,
      roomId: params.roomId,
      teamId: params.teamId,
      senderId: params.senderId,
      senderName: safeName,
      senderAvatar: safeAvatar,
      text: trimmed,
      createdAt: serverTimestamp(),
      type: 'text',
    });
    return msgRef.id;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${getMessagesCollectionPath(params.roomId, params.teamId)}/${msgRef.id}`
    );
  }
}

export async function deleteOwnTeamChatMessage(
  roomId: string,
  teamId: TeamSide,
  messageId: string
): Promise<void> {
  const path = `${getMessagesCollectionPath(roomId, teamId)}/${messageId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'teamChats', teamId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
