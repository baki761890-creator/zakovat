import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './firebase';
import { captureSentryError } from './sentryService';
import {
  ActivityCategory,
  ErrorReportEntry,
  ErrorSource,
  LogSeverity,
  MetricType,
  MonitoringServiceName,
  ServerTelemetrySnapshot,
  SystemLogEntry,
  SystemMetricEntry,
  UserActivityEntry,
} from '../types';

export const SLOW_THRESHOLDS_MS: Record<MetricType, number> = {
  api_response: 1200,
  firestore_query: 600,
  page_load: 1500,
  game_sync: 600,
  matchmaking_duration: 5000,
  chat_delivery: 500,
  backend_execution: 1200,
};

const FORBIDDEN_METADATA_KEYS = new Set([
  'text',
  'chattext',
  'messagetext',
  'password',
  'token',
  'secret',
  'apikey',
  'email',
  'authorization',
  'cookie',
  'credential',
  'idtoken',
  'accesstoken',
  'refreshtoken',
]);

export function generateRequestId(prefix = 'req'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStartOfTodayDate(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function sanitizeLogMessage(raw: unknown): string {
  const str = raw instanceof Error ? raw.message : String(raw ?? '');
  return str
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[A-Za-z0-9]{16,}/g, '[REDACTED_SECRET]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(password|token|secret|apiKey)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .trim()
    .slice(0, 300) || 'Event recorded';
}

export function sanitizeMetadata(
  raw?: Record<string, unknown>
): Record<string, string | number | boolean> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string | number | boolean> = {};
  let count = 0;

  for (const [key, val] of Object.entries(raw)) {
    if (count >= 8) break;
    const cleanKey = key.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
    if (!cleanKey || FORBIDDEN_METADATA_KEYS.has(cleanKey.toLowerCase())) continue;

    if (typeof val === 'boolean') {
      out[cleanKey] = val;
      count += 1;
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[cleanKey] = Math.round(val * 100) / 100;
      count += 1;
    } else if (typeof val === 'string') {
      out[cleanKey] = sanitizeLogMessage(val).slice(0, 120);
      count += 1;
    }
  }

  return count > 0 ? out : undefined;
}

function getSafeRoute(): string {
  try {
    return (window.location.pathname || '/').slice(0, 160);
  } catch {
    return '/';
  }
}

function isMonitoringCollectionPath(path: string | null | undefined): boolean {
  if (!path) return false;
  return (
    path.startsWith('systemLogs') ||
    path.startsWith('systemMetrics') ||
    path.startsWith('errorReports') ||
    path.startsWith('userActivity')
  );
}

function isSafeId(val: unknown): val is string {
  return typeof val === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(val);
}

export interface LogSystemEventInput {
  severity: LogSeverity;
  service: MonitoringServiceName;
  eventName: string;
  message: string;
  uid?: string;
  username?: string;
  roomId?: string;
  gameId?: string;
  requestId?: string;
  errorCode?: string;
  durationMs?: number;
  metadata?: Record<string, unknown>;
  activityCategory?: ActivityCategory;
  activityStatus?: 'success' | 'failed' | 'blocked';
}

export async function logSystemEvent(input: LogSystemEventInput): Promise<string> {
  const requestId = (input.requestId || generateRequestId()).slice(0, 64);
  if (!isFirebaseConfigured || !db) return requestId;

  const currentUid = auth?.currentUser?.uid;
  const uid = currentUid;
  if (!isSafeId(uid)) return requestId;

  const logRef = doc(collection(db, 'systemLogs'));
  const dateKey = getDateKey();
  const cleanMeta = sanitizeMetadata(input.metadata);
  const safeEvent = input.eventName.trim().slice(0, 80) || 'event';

  const payload: Record<string, unknown> = {
    logId: logRef.id,
    timestamp: serverTimestamp(),
    dateKey,
    severity: input.severity,
    service: input.service,
    eventName: safeEvent,
    uid,
    requestId,
    message: sanitizeLogMessage(input.message),
  };

  if (isSafeId(input.roomId)) payload.roomId = input.roomId;
  if (isSafeId(input.gameId)) payload.gameId = input.gameId;
  if (input.errorCode && input.errorCode.trim()) {
    payload.errorCode = input.errorCode.trim().slice(0, 64);
  }
  if (typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)) {
    payload.durationMs = Math.min(600_000, Math.max(0, Math.round(input.durationMs)));
  }
  if (cleanMeta) {
    payload.metadata = cleanMeta;
  }

  try {
    await setDoc(logRef, payload);
    if (input.activityCategory) {
      await recordUserActivity({
        uid,
        username: input.username || auth?.currentUser?.displayName || uid.slice(0, 12),
        eventName: safeEvent,
        category: input.activityCategory,
        roomId: input.roomId,
        requestId,
        status: input.activityStatus || (input.severity === 'ERROR' ? 'failed' : 'success'),
      });
    }
  } catch {
    // Telemetry must never break primary platform operations
  }

  return requestId;
}

export async function recordUserActivity(params: {
  uid?: string;
  username: string;
  eventName: string;
  category: ActivityCategory;
  roomId?: string;
  requestId?: string;
  status?: 'success' | 'failed' | 'blocked';
}): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const uid = auth?.currentUser?.uid;
  if (!isSafeId(uid)) return;

  const actRef = doc(collection(db, 'userActivity'));
  const safeUsername =
    sanitizeLogMessage(params.username || 'scholar').replace(/\s+/g, '_').slice(0, 32) || 'scholar';

  const payload: Record<string, unknown> = {
    activityId: actRef.id,
    timestamp: serverTimestamp(),
    dateKey: getDateKey(),
    uid,
    username: safeUsername,
    eventName: params.eventName.trim().slice(0, 80),
    category: params.category,
    requestId: (params.requestId || generateRequestId('act')).slice(0, 64),
    status: params.status || 'success',
  };
  if (isSafeId(params.roomId)) payload.roomId = params.roomId;

  try {
    await setDoc(actRef, payload);
  } catch {
    // Non-blocking
  }
}

export async function recordPerformanceMetric(params: {
  metricType: MetricType;
  operation: string;
  durationMs: number;
  success?: boolean;
  roomId?: string;
  requestId?: string;
}): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const uid = auth?.currentUser?.uid;
  if (!isSafeId(uid)) return;

  const clampedMs = Math.min(600_000, Math.max(0, Math.round(params.durationMs)));
  const threshold = SLOW_THRESHOLDS_MS[params.metricType] ?? 1000;
  const metricRef = doc(collection(db, 'systemMetrics'));

  const payload: Record<string, unknown> = {
    metricId: metricRef.id,
    timestamp: serverTimestamp(),
    dateKey: getDateKey(),
    metricType: params.metricType,
    operation: params.operation.trim().slice(0, 80) || params.metricType,
    durationMs: clampedMs,
    isSlow: clampedMs >= threshold,
    success: params.success !== false,
    uid,
    requestId: (params.requestId || generateRequestId('met')).slice(0, 64),
  };
  if (isSafeId(params.roomId)) payload.roomId = params.roomId;

  try {
    await setDoc(metricRef, payload);
  } catch {
    // Non-blocking
  }
}

export async function recordErrorReport(params: {
  source: ErrorSource;
  error: unknown;
  errorCode?: string;
  severity?: 'WARN' | 'ERROR';
  route?: string;
  roomId?: string;
  requestId?: string;
  firestorePath?: string | null;
}): Promise<void> {
  if (isMonitoringCollectionPath(params.firestorePath)) return;

  const requestId = (params.requestId || generateRequestId('err')).slice(0, 64);
  const route = (params.route || getSafeRoute()).slice(0, 160);
  const message = sanitizeLogMessage(params.error);

  const extractedCode =
    params.errorCode ||
    (typeof params.error === 'object' && params.error !== null && 'code' in params.error
      ? String((params.error as { code?: unknown }).code)
      : 'runtime_error');
  const errorCode = extractedCode.slice(0, 64) || 'runtime_error';

  const sentryEventId = captureSentryError(params.error, {
    source: params.source,
    route,
    requestId,
    errorCode,
  });

  if (!isFirebaseConfigured || !db) return;
  const uid = auth?.currentUser?.uid;
  if (!isSafeId(uid)) return;

  const errRef = doc(collection(db, 'errorReports'));
  const dateKey = getDateKey();
  const payload: Record<string, unknown> = {
    errorId: errRef.id,
    timestamp: serverTimestamp(),
    dateKey,
    source: params.source,
    severity: params.severity || 'ERROR',
    errorCode,
    message,
    route,
    requestId,
    uid,
    status: 'open',
  };
  if (isSafeId(params.roomId)) payload.roomId = params.roomId;
  if (sentryEventId) payload.sentryEventId = sentryEventId.slice(0, 64);

  const sourceToService: Record<ErrorSource, MonitoringServiceName> = {
    react_frontend: 'frontend',
    firebase_auth: 'auth',
    firestore: 'firestore',
    cloud_functions: 'functions',
    backend_api: 'api',
    matchmaking: 'matchmaking',
    game_sync: 'gameplay',
    text_chat: 'chat',
    rating_calc: 'rating',
  };

  try {
    await setDoc(errRef, payload);
    const service = sourceToService[params.source];
    const isPermissionDenied =
      errorCode.toLowerCase().includes('permission') ||
      message.toLowerCase().includes('missing or insufficient permissions');

    await logSystemEvent({
      severity: params.severity || 'ERROR',
      service,
      eventName: isPermissionDenied
        ? 'unauthorized_access_attempt'
        : params.source === 'firestore'
        ? 'firestore_operation_failed'
        : params.source === 'backend_api'
        ? 'api_request_failed'
        : `${params.source}_error`,
      message,
      roomId: params.roomId,
      requestId,
      errorCode,
      metadata: {
        route,
        ...(params.firestorePath ? { path: params.firestorePath.slice(0, 100) } : {}),
      },
      ...(isPermissionDenied
        ? { activityCategory: 'security' as ActivityCategory, activityStatus: 'blocked' as const }
        : {}),
    });
  } catch {
    // Non-blocking
  }
}

export async function measureFirestoreOp<T>(
  operation: string,
  fn: () => Promise<T>,
  roomId?: string
): Promise<T> {
  const start = performance.now();
  const reqId = generateRequestId('fs');
  let success = true;
  try {
    return await fn();
  } catch (err) {
    success = false;
    throw err;
  } finally {
    const durationMs = Math.round(performance.now() - start);
    if (auth?.currentUser?.uid) {
      void recordPerformanceMetric({
        metricType: 'firestore_query',
        operation,
        durationMs,
        success,
        roomId,
        requestId: reqId,
      });
    }
  }
}

// -----------------------------------------------------------------------------
// Admin Monitoring Dashboard Data Fetchers & Real-Time Subscriptions
// -----------------------------------------------------------------------------

export interface MonitoringOverviewStats {
  totalUsers: number;
  onlineUsers: number;
  registeredToday: number;
  totalRooms: number;
  activeRooms: number;
  totalGames: number;
  gamesToday: number;
  activeMatchmaking: number;
  textChatMessages: number;
  firebaseErrors: number;
  backendApiErrors: number;
  unauthorizedAttempts: number;
}

export async function fetchMonitoringOverviewCounts(): Promise<MonitoringOverviewStats> {
  const startOfToday = Timestamp.fromDate(getStartOfTodayDate());

  const [
    totalUsersSnap,
    onlineUsersSnap,
    regTodaySnap,
    totalRoomsSnap,
    activeRoomsSnap,
    totalGamesSnap,
    gamesTodaySnap,
    activeMatchmakingSnap,
    chatEventsSnap,
    firebaseErrSnap,
    backendErrSnap,
    unauthorizedSnap,
  ] = await Promise.all([
    getCountFromServer(collection(db, 'users')),
    getCountFromServer(query(collection(db, 'users'), where('isOnline', '==', true))),
    getCountFromServer(query(collection(db, 'users'), where('createdAt', '>=', startOfToday))),
    getCountFromServer(collection(db, 'rooms')),
    getCountFromServer(
      query(collection(db, 'rooms'), where('status', 'in', ['waiting', 'starting', 'in_game']))
    ),
    getCountFromServer(collection(db, 'games')),
    getCountFromServer(query(collection(db, 'games'), where('createdAt', '>=', startOfToday))),
    getCountFromServer(
      query(collection(db, 'matchmakingQueue'), where('status', '==', 'searching'))
    ),
    getCountFromServer(
      query(collection(db, 'systemLogs'), where('eventName', '==', 'text_message_sent'))
    ),
    getCountFromServer(
      query(collection(db, 'errorReports'), where('source', 'in', ['firestore', 'firebase_auth']))
    ),
    getCountFromServer(
      query(
        collection(db, 'errorReports'),
        where('source', 'in', ['backend_api', 'cloud_functions'])
      )
    ),
    getCountFromServer(
      query(
        collection(db, 'systemLogs'),
        where('eventName', '==', 'unauthorized_access_attempt')
      )
    ),
  ]);

  return {
    totalUsers: totalUsersSnap.data().count,
    onlineUsers: onlineUsersSnap.data().count,
    registeredToday: regTodaySnap.data().count,
    totalRooms: totalRoomsSnap.data().count,
    activeRooms: activeRoomsSnap.data().count,
    totalGames: totalGamesSnap.data().count,
    gamesToday: gamesTodaySnap.data().count,
    activeMatchmaking: activeMatchmakingSnap.data().count,
    textChatMessages: chatEventsSnap.data().count,
    firebaseErrors: firebaseErrSnap.data().count,
    backendApiErrors: backendErrSnap.data().count,
    unauthorizedAttempts: unauthorizedSnap.data().count,
  };
}

export function subscribeMonitoringStreams(callbacks: {
  onLogs: (logs: SystemLogEntry[]) => void;
  onErrors: (errors: ErrorReportEntry[]) => void;
  onMetrics: (metrics: SystemMetricEntry[]) => void;
  onActivities: (activities: UserActivityEntry[]) => void;
  onListenerError?: (err: unknown) => void;
}): Unsubscribe {
  const unsubLogs = onSnapshot(
    query(collection(db, 'systemLogs'), orderBy('timestamp', 'desc'), limit(200)),
    (snap) => callbacks.onLogs(snap.docs.map((d) => d.data() as SystemLogEntry)),
    (err) => callbacks.onListenerError?.(err)
  );

  const unsubErrors = onSnapshot(
    query(collection(db, 'errorReports'), orderBy('timestamp', 'desc'), limit(150)),
    (snap) => callbacks.onErrors(snap.docs.map((d) => d.data() as ErrorReportEntry)),
    (err) => callbacks.onListenerError?.(err)
  );

  const unsubMetrics = onSnapshot(
    query(collection(db, 'systemMetrics'), orderBy('timestamp', 'desc'), limit(200)),
    (snap) => callbacks.onMetrics(snap.docs.map((d) => d.data() as SystemMetricEntry)),
    (err) => callbacks.onListenerError?.(err)
  );

  const unsubActivities = onSnapshot(
    query(collection(db, 'userActivity'), orderBy('timestamp', 'desc'), limit(100)),
    (snap) => callbacks.onActivities(snap.docs.map((d) => d.data() as UserActivityEntry)),
    (err) => callbacks.onListenerError?.(err)
  );

  return () => {
    unsubLogs();
    unsubErrors();
    unsubMetrics();
    unsubActivities();
  };
}

export async function resolveErrorReportAdmin(
  errorId: string,
  status: 'open' | 'resolved'
): Promise<void> {
  await updateDoc(doc(db, 'errorReports', errorId), { status });
}

export async function runRetentionCleanupAdmin(daysToKeep: number): Promise<{
  deletedLogs: number;
  deletedMetrics: number;
  deletedErrors: number;
  deletedActivities: number;
}> {
  const safeDays = Math.max(1, Math.min(365, Math.floor(daysToKeep)));
  const cutoffDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const cutoffTs = Timestamp.fromDate(cutoffDate);

  const deleteOlderFrom = async (
    colName: 'systemLogs' | 'systemMetrics' | 'errorReports' | 'userActivity',
    onlyResolved = false
  ): Promise<number> => {
    const q = query(
      collection(db, colName),
      where('timestamp', '<', cutoffTs),
      limit(200)
    );
    const snap = await getDocs(q);
    const targets = onlyResolved
      ? snap.docs.filter((d) => (d.data() as ErrorReportEntry).status === 'resolved')
      : snap.docs;

    if (targets.length === 0) return 0;
    const batch = writeBatch(db);
    targets.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return targets.length;
  };

  const [deletedLogs, deletedMetrics, deletedErrors, deletedActivities] = await Promise.all([
    deleteOlderFrom('systemLogs'),
    deleteOlderFrom('systemMetrics'),
    deleteOlderFrom('errorReports', true),
    deleteOlderFrom('userActivity'),
  ]);

  await logSystemEvent({
    severity: 'INFO',
    service: 'monitoring',
    eventName: 'retention_cleanup_executed',
    message: `Retention cleanup completed (older than ${safeDays}d): ${
      deletedLogs + deletedMetrics + deletedErrors + deletedActivities
    } records removed.`,
    metadata: {
      daysToKeep: safeDays,
      deletedLogs,
      deletedMetrics,
      deletedErrors,
      deletedActivities,
    },
  });

  return { deletedLogs, deletedMetrics, deletedErrors, deletedActivities };
}

export async function fetchServerTelemetryAdmin(): Promise<ServerTelemetrySnapshot | null> {
  try {
    const user = auth?.currentUser;
    if (!user) return null;
    const idToken = await user.getIdToken();
    const res = await fetch('/api/monitoring/server-telemetry', {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerTelemetrySnapshot;
  } catch {
    return null;
  }
}
