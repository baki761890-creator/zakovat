import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { AccessToken } from 'livekit-server-sdk';

const livekitApiKey = defineSecret('LIVEKIT_API_KEY');
const livekitApiSecret = defineSecret('LIVEKIT_API_SECRET');
const livekitUrlParam = defineString('LIVEKIT_URL');
const firestoreDbIdParam = defineString('FIRESTORE_DATABASE_ID', { default: '(default)' });

function getAdminApp() {
  return getApps().length ? getApp() : initializeApp();
}

function getDb() {
  const app = getAdminApp();
  const dbId = firestoreDbIdParam.value();
  return dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
}

async function mintVerifiedTeamVoiceToken(uid: string, roomId: string) {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(roomId)) {
    throw new HttpsError('invalid-argument', 'A valid roomId is required.');
  }

  const db = getDb();
  const roomSnap = await db.doc(`rooms/${roomId}`).get();
  if (!roomSnap.exists) {
    throw new HttpsError('not-found', 'Room not found.');
  }

  const roomData = roomSnap.data() || {};
  const status = String(roomData.status || '');
  if (status !== 'waiting' && status !== 'starting' && status !== 'in_game') {
    throw new HttpsError('failed-precondition', 'This room is no longer active.');
  }
  if (roomData.voiceEnabled === false) {
    throw new HttpsError('permission-denied', 'Host has disabled voice chat for this room.');
  }

  const participantSnap = await db.doc(`rooms/${roomId}/participants/${uid}`).get();
  if (!participantSnap.exists) {
    throw new HttpsError('permission-denied', 'You are not an active participant in this room.');
  }

  const pData = participantSnap.data() || {};
  const team = pData.team;
  if (team !== 'A' && team !== 'B') {
    throw new HttpsError('permission-denied', 'No valid team assignment found.');
  }

  const apiKey = livekitApiKey.value();
  const apiSecret = livekitApiSecret.value();
  const serverUrl = livekitUrlParam.value();

  if (!apiKey || !apiSecret || !serverUrl) {
    throw new HttpsError('failed-precondition', 'LiveKit server credentials are not configured.');
  }

  const channelTeam = team === 'A' ? 'blue' : 'red';
  const roomCodeSafe = String(roomData.roomCode || roomId)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toLowerCase();
  const roomName = `zakovat-${roomCodeSafe}-${channelTeam}`;

  const displayName = String(pData.displayName || pData.username || uid).slice(0, 48);
  const username = String(pData.username || '').slice(0, 24);

  const token = new AccessToken(apiKey, apiSecret, {
    identity: uid,
    name: displayName,
    metadata: JSON.stringify({ team, username }),
    ttl: '15m',
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
  });

  return {
    configured: true,
    token: await token.toJwt(),
    serverUrl,
    roomName,
    team,
  };
}

/**
 * Callable Cloud Function for Firebase SDK clients.
 */
export const generateTeamVoiceTokenCallable = onCall(
  {
    secrets: [livekitApiKey, livekitApiSecret],
    cors: true,
  },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Authentication is required.');
    }
    const roomId = typeof request.data?.roomId === 'string' ? request.data.roomId.trim() : '';
    return mintVerifiedTeamVoiceToken(request.auth.uid, roomId);
  }
);

/**
 * HTTPS endpoint supporting Authorization: Bearer <firebaseIdToken>.
 */
export const generateTeamVoiceToken = onRequest(
  {
    secrets: [livekitApiKey, livekitApiSecret],
    cors: true,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ errorCode: 'UNAUTHENTICATED', error: 'Authentication required' });
      return;
    }
    try {
      const decoded = await getAuth(getAdminApp()).verifyIdToken(match[1].trim());
      const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
      const result = await mintVerifiedTeamVoiceToken(decoded.uid, roomId);
      res.json(result);
    } catch (error) {
      if (error instanceof HttpsError) {
        const status =
          error.code === 'unauthenticated'
            ? 401
            : error.code === 'permission-denied'
            ? 403
            : error.code === 'not-found'
            ? 404
            : error.code === 'invalid-argument'
            ? 400
            : 503;
        res.status(status).json({ errorCode: error.code.toUpperCase(), error: error.message });
        return;
      }
      res.status(401).json({ errorCode: 'INVALID_TOKEN', error: 'Invalid Firebase ID token' });
    }
  }
);
