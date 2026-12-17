import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { AccessToken } from 'livekit-server-sdk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return {};
    return parsed;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseAppletConfig();
const resolvedProjectId =
  process.env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId || '';
const resolvedDatabaseId =
  process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
  firebaseConfig.firestoreDatabaseId ||
  '(default)';

function getFirebaseAdminAuth() {
  if (!resolvedProjectId) return null;
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: resolvedProjectId });
  return getAuth(app);
}

function getLiveKitConfig(): { url: string; apiKey: string; apiSecret: string } | null {
  const url = (process.env.LIVEKIT_URL || '').trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  if (!url || !apiKey || !apiSecret) return null;
  if (!/^wss?:\/\/.+/.test(url)) return null;
  return { url, apiKey, apiSecret };
}

type FirestoreFieldValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
};

async function fetchFirestoreDocAsCaller(
  docPath: string,
  idToken: string
): Promise<{ exists: boolean; data: Record<string, string | boolean | number> }> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    resolvedProjectId
  )}/databases/${encodeURIComponent(resolvedDatabaseId)}/documents/${docPath}`;

  const res = await fetch(endpoint, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404) {
    return { exists: false, data: {} };
  }
  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    throw new Error(`Firestore lookup failed (${res.status}): ${bodyText.slice(0, 200)}`);
  }

  const json = (await res.json()) as { fields?: Record<string, FirestoreFieldValue> };
  const fields = json.fields || {};
  const out: Record<string, string | boolean | number> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v.stringValue === 'string') out[k] = v.stringValue;
    else if (typeof v.booleanValue === 'boolean') out[k] = v.booleanValue;
    else if (typeof v.integerValue === 'string') out[k] = Number(v.integerValue);
  }
  return { exists: true, data: out };
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Simple in-memory rate limiter for AI endpoints
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

const VALID_CATEGORIES = [
  'History',
  'Geography',
  'Science',
  'Mathematics',
  'Literature',
  'Technology',
  'Logic',
  'General Knowledge',
  'Sports',
  'Art and Culture',
  'Mixed',
];

const VALID_DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'];

const LANGUAGE_INSTRUCTIONS: Record<'uz' | 'ru' | 'en', string> = {
  uz: 'Uzbek language using standard Latin script (Oʻzbek tili, lotin alifbosida)',
  ru: 'Russian language (на русском языке)',
  en: 'English language',
};

function parseLanguage(raw: unknown): 'uz' | 'ru' | 'en' {
  return raw === 'uz' || raw === 'ru' || raw === 'en' ? raw : 'uz';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/ai/status', (_req, res) => {
    const client = getGeminiClient();
    res.json({ configured: Boolean(client) });
  });

  app.post('/api/ai/generate-questions', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ configured: false, error: 'AI provider not configured' });
      return;
    }

    const body = req.body as {
      category?: unknown;
      difficulty?: unknown;
      count?: unknown;
      language?: unknown;
    };

    const category =
      typeof body.category === 'string' && VALID_CATEGORIES.includes(body.category)
        ? body.category
        : 'Mixed';
    const difficulty =
      typeof body.difficulty === 'string' && VALID_DIFFICULTIES.includes(body.difficulty)
        ? body.difficulty
        : 'medium';
    const language = parseLanguage(body.language);
    const rawCount = typeof body.count === 'number' ? body.count : 5;
    const count = Math.min(Math.max(Math.floor(rawCount), 1), 15);
    const requestedLanguage = LANGUAGE_INSTRUCTIONS[language];

    try {
      const prompt = [
        `Generate ${count} original, high-quality Zakovat-style intellectual quiz questions in ${requestedLanguage}.`,
        `Category focus: ${category === 'Mixed' ? 'Diverse mix across History, Science, Literature, Logic, Geography, Art and Culture' : category}.`,
        `Difficulty level: ${difficulty.toUpperCase()}.`,
        `IMPORTANT: Write every natural-language value in questionText, answer, acceptedAnswers, and explanation exclusively in ${requestedLanguage}. Do not use English for these fields unless English was requested.`,
        `Keep the "category" JSON field as one of these exact canonical English keys: ${VALID_CATEGORIES.filter((c) => c !== 'Mixed').join(', ')}.`,
        'Zakovat questions emphasize lateral thinking, factual precision, historical/scientific connections, and concise single-phrase answers (1 to 4 words).',
        'Provide clear, insightful 1-2 sentence explanations for why the answer is correct.',
        'Include acceptedAnswers containing common valid phrasings or synonyms (lowercase).',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            `You are a master Zakovat intellectual tournament question author. The required output language is ${requestedLanguage}. Keep questionText, answer, acceptedAnswers, and explanation exclusively in that language; do not default to English. Keep category as a canonical English category key. Return accurate, verifiable trivia and logic questions in valid JSON.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionText: { type: Type.STRING },
                category: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                answer: { type: Type.STRING },
                acceptedAnswers: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                explanation: { type: Type.STRING },
              },
              required: [
                'questionText',
                'category',
                'difficulty',
                'answer',
                'acceptedAnswers',
                'explanation',
              ],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed)) {
        res.status(502).json({ error: 'Unexpected AI response shape' });
        return;
      }

      const sanitized = parsed.slice(0, count).map((q: Record<string, unknown>) => ({
        questionText: String(q.questionText ?? '').slice(0, 600),
        category:
          typeof q.category === 'string' && VALID_CATEGORIES.includes(q.category) && q.category !== 'Mixed'
            ? q.category
            : category === 'Mixed'
            ? 'General Knowledge'
            : category,
        difficulty:
          typeof q.difficulty === 'string' && VALID_DIFFICULTIES.includes(q.difficulty.toLowerCase())
            ? q.difficulty.toLowerCase()
            : difficulty,
        answer: String(q.answer ?? '').slice(0, 160),
        acceptedAnswers: Array.isArray(q.acceptedAnswers)
          ? q.acceptedAnswers.slice(0, 8).map((a) => String(a).slice(0, 160))
          : [],
        explanation: String(q.explanation ?? '').slice(0, 800),
      }));

      res.json({ configured: true, questions: sanitized });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI generation failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/evaluate-answer', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Rate limit exceeded' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ configured: false, error: 'AI provider not configured' });
      return;
    }

    const body = req.body as {
      questionText?: unknown;
      canonicalAnswer?: unknown;
      acceptedAnswers?: unknown;
      userAnswer?: unknown;
      language?: unknown;
    };

    const questionText = typeof body.questionText === 'string' ? body.questionText.slice(0, 600) : '';
    const canonicalAnswer =
      typeof body.canonicalAnswer === 'string' ? body.canonicalAnswer.slice(0, 200) : '';
    const userAnswer = typeof body.userAnswer === 'string' ? body.userAnswer.slice(0, 200) : '';
    const language = parseLanguage(body.language);
    const acceptedAnswers = Array.isArray(body.acceptedAnswers)
      ? body.acceptedAnswers.slice(0, 10).map((item) => String(item).slice(0, 160))
      : [];

    if (!questionText || !canonicalAnswer || !userAnswer.trim()) {
      res.status(400).json({ error: 'Missing required evaluation fields' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Question: ${questionText}`,
          `Canonical Answer: ${canonicalAnswer}`,
          `Accepted Variants: ${acceptedAnswers.join(', ')}`,
          `Player Submitted Answer: ${userAnswer}`,
          `Evaluate whether the player answer should be accepted as correct in a Zakovat tournament (allow minor typos, articles, surnames if unambiguous, valid cross-language equivalents, or exact synonyms; reject vague or factually wrong answers). Write the brief 1-sentence feedback strictly in ${LANGUAGE_INSTRUCTIONS[language]}.`,
        ].join('\n'),
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: { type: Type.BOOLEAN },
              feedback: { type: Type.STRING },
            },
            required: ['isCorrect', 'feedback'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        isCorrect?: boolean;
        feedback?: string;
      };
      res.json({
        configured: true,
        isCorrect: Boolean(parsed.isCorrect),
        feedback: String(parsed.feedback ?? '').slice(0, 300),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI evaluation failed';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/voice/status', (_req, res) => {
    const cfg = getLiveKitConfig();
    res.json({
      configured: Boolean(cfg),
      serverUrl: cfg ? cfg.url : null,
    });
  });

  app.post('/api/voice/token', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        errorCode: 'RATE_LIMITED',
        error: 'Too many voice token requests. Please wait a moment.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({
        errorCode: 'UNAUTHENTICATED',
        error: 'Authentication token is required.',
      });
      return;
    }
    const idToken = match[1].trim();

    const adminAuth = getFirebaseAdminAuth();
    if (!adminAuth || !resolvedProjectId) {
      res.status(503).json({
        configured: false,
        errorCode: 'FIREBASE_NOT_CONFIGURED',
        error: 'Firebase project is not configured on the server.',
      });
      return;
    }

    let uid = '';
    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      uid = decoded.uid;
    } catch {
      res.status(401).json({
        errorCode: 'INVALID_TOKEN',
        error: 'Invalid or expired Firebase authentication token.',
      });
      return;
    }

    const body = req.body as { roomId?: unknown };
    const roomId = typeof body?.roomId === 'string' ? body.roomId.trim() : '';
    if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(roomId)) {
      res.status(400).json({
        errorCode: 'INVALID_ROOM_ID',
        error: 'A valid roomId is required.',
      });
      return;
    }

    const livekit = getLiveKitConfig();
    if (!livekit) {
      res.status(503).json({
        configured: false,
        errorCode: 'VOICE_NOT_CONFIGURED',
        error: 'LiveKit voice server credentials are not configured.',
      });
      return;
    }

    try {
      const [roomDoc, participantDoc] = await Promise.all([
        fetchFirestoreDocAsCaller(`rooms/${encodeURIComponent(roomId)}`, idToken),
        fetchFirestoreDocAsCaller(
          `rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(uid)}`,
          idToken
        ),
      ]);

      if (!roomDoc.exists) {
        res.status(404).json({
          errorCode: 'ROOM_NOT_FOUND',
          error: 'Room not found.',
        });
        return;
      }

      const roomStatus = String(roomDoc.data.status || '');
      if (roomStatus !== 'waiting' && roomStatus !== 'starting' && roomStatus !== 'in_game') {
        res.status(403).json({
          errorCode: 'ROOM_ENDED',
          error: 'This room is no longer active.',
        });
        return;
      }

      if (roomDoc.data.voiceEnabled === false) {
        res.status(403).json({
          errorCode: 'VOICE_DISABLED',
          error: 'Host has disabled voice chat for this room.',
        });
        return;
      }

      if (!participantDoc.exists) {
        res.status(403).json({
          errorCode: 'NOT_PARTICIPANT',
          error: 'You are not an active participant in this room.',
        });
        return;
      }

      const team = participantDoc.data.team;
      if (team !== 'A' && team !== 'B') {
        res.status(403).json({
          errorCode: 'INVALID_TEAM',
          error: 'No valid team assignment found for this participant.',
        });
        return;
      }

      const channelTeam = team === 'A' ? 'blue' : 'red';
      const roomCodeSafe = String(roomDoc.data.roomCode || roomId)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .toLowerCase();
      const livekitRoomName = `zakovat-${roomCodeSafe}-${channelTeam}`;

      const displayName = String(
        participantDoc.data.displayName || participantDoc.data.username || uid
      ).slice(0, 48);
      const username = String(participantDoc.data.username || '').slice(0, 24);

      const at = new AccessToken(livekit.apiKey, livekit.apiSecret, {
        identity: uid,
        name: displayName,
        metadata: JSON.stringify({ team, username }),
        ttl: '15m',
      });

      at.addGrant({
        roomJoin: true,
        room: livekitRoomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      });

      const token = await at.toJwt();
      res.json({
        configured: true,
        token,
        serverUrl: livekit.url,
        roomName: livekitRoomName,
        team,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to mint voice token';
      res.status(500).json({
        errorCode: 'TOKEN_ERROR',
        error: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zakovat Online server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
