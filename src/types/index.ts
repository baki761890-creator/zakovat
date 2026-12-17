import { Timestamp } from 'firebase/firestore';

export type AppLanguage = 'uz' | 'ru' | 'en';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'player' | 'admin';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type RoomDifficulty = 'mixed' | Difficulty;

export type GameMode = 'team' | 'ranked_1v1';
export type GameFormat = '1x1' | '2x2' | '3x3' | '4x4' | '5x5';
export type TeamSide = 'A' | 'B';

export type QuestionCategory =
  | 'History'
  | 'Geography'
  | 'Science'
  | 'Mathematics'
  | 'Literature'
  | 'Technology'
  | 'Logic'
  | 'General Knowledge'
  | 'Sports'
  | 'Art and Culture';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  photoURL: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  totalPoints: number;
  weeklyPoints: number;
  monthlyPoints: number;
  rating: number;
  level: number;
  experience: number;
  achievements: string[];
  isOnline: boolean;
  lastSeen: Timestamp;
  role: UserRole;
  isBlocked: boolean;
  preferredLanguage?: AppLanguage;
  preferredTheme?: ThemeMode;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  provider?: 'password' | 'google.com';
  favoriteQuestionIds: string[];
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  updatedAt: Timestamp;
}

export interface QuestionTextTranslation {
  questionText?: string;
}

export interface QuestionAnswerTranslation {
  answer?: string;
  acceptedAnswers?: string[];
  explanation?: string;
}

export interface FullQuestionTranslation extends QuestionTextTranslation, QuestionAnswerTranslation {}

export interface QuestionItem {
  questionId: string;
  questionText: string;
  category: QuestionCategory | string;
  difficulty: Difficulty;
  imageURL?: string;
  translations?: Partial<Record<AppLanguage, QuestionTextTranslation>>;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  isApproved: boolean;
  status: 'pending' | 'approved' | 'rejected';
  reportCount: number;
}

export interface QuestionAnswerItem {
  questionId: string;
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  translations?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>;
  createdBy: string;
  isApproved: boolean;
  createdAt: Timestamp;
}

export interface FullQuestion extends Omit<QuestionItem, 'translations'> {
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  translations?: Partial<Record<AppLanguage, FullQuestionTranslation>>;
}

export type RoomStatus = 'waiting' | 'starting' | 'in_game' | 'finished' | 'terminated';

export interface Room {
  roomId: string;
  roomCode: string;
  name: string;
  hostUid: string;
  mode: GameMode;
  format: GameFormat;
  maxPlayers: number;
  isPrivate: boolean;
  category: string;
  difficulty: RoomDifficulty;
  questionCount: number;
  questionDurationSec: number;
  status: RoomStatus;
  participantUids: string[];
  activeGameId?: string;
  chatEnabled?: boolean;
  voiceEnabled?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RoomParticipant {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  rating: number;
  team: TeamSide;
  isReady: boolean;
  isConnected: boolean;
  voiceConnected?: boolean;
  microphoneEnabled?: boolean;
  lastVoiceHeartbeat?: Timestamp;
  joinedAt: Timestamp;
  lastHeartbeat: Timestamp;
}

export interface TeamChatMessage {
  messageId: string;
  roomId: string;
  teamId: TeamSide;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  createdAt: Timestamp | null;
  type: 'text';
}

export interface MatchmakingEntry {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  rating: number;
  status: 'searching' | 'matched';
  matchedRoomId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type GamePhase = 'question' | 'locked' | 'reveal' | 'finished';

export interface PublicGameQuestion {
  questionId: string;
  questionText: string;
  category: string;
  difficulty: Difficulty;
  imageURL?: string;
  translations?: Partial<Record<AppLanguage, QuestionTextTranslation>>;
}

export interface GameSession {
  gameId: string;
  roomId: string;
  hostUid: string;
  mode: GameMode;
  format: GameFormat;
  status: 'active' | 'finished' | 'terminated';
  phase: GamePhase;
  currentRoundIndex: number;
  totalRounds: number;
  questionDurationSec: number;
  roundStartedAtMs: number;
  roundEndsAtMs: number;
  currentQuestion: PublicGameQuestion;
  teamScores: { A: number; B: number };
  playerScores: Record<string, number>;
  playerTeams: Record<string, TeamSide>;
  playerUids: string[];
  finishedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GameHostKey {
  roundIndex: number;
  questionId: string;
  questionText: string;
  category: string;
  difficulty: Difficulty;
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  translations?: Partial<Record<AppLanguage, FullQuestionTranslation>>;
}

export interface GameSubmission {
  submissionId: string;
  roundIndex: number;
  uid: string;
  username: string;
  team: TeamSide;
  answerText: string;
  submittedAt: Timestamp;
}

export interface RoundPlayerResult {
  uid: string;
  username: string;
  team: TeamSide;
  submittedAnswer: string;
  isCorrect: boolean;
  pointsAwarded: number;
}

export interface GameReveal {
  roundIndex: number;
  questionId: string;
  answer: string;
  explanation: string;
  translations?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>;
  results: RoundPlayerResult[];
  revealedAt: Timestamp;
}

export interface MatchPlayerSummary {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  team: TeamSide;
  score: number;
  ratingBefore: number;
  ratingDelta: number;
}

export interface MatchRecord {
  matchId: string;
  gameId: string;
  mode: GameMode;
  format: GameFormat;
  playerUids: string[];
  teamAScore: number;
  teamBScore: number;
  winner: 'A' | 'B' | 'draw';
  ratingChanges: Record<string, number>;
  playerSummaries: MatchPlayerSummary[];
  durationSec: number;
  createdAt: Timestamp;
}

export interface PracticeSession {
  sessionId: string;
  uid: string;
  difficulty: Difficulty;
  category: string;
  totalQuestions: number;
  playerScore: number;
  botScore: number;
  winner: 'player' | 'bot' | 'draw';
  usedAiProvider: boolean;
  createdAt: Timestamp;
}

export interface FriendRequest {
  requestId: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName: string;
  senderPhotoURL: string;
  receiverUid: string;
  receiverUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Friendship {
  friendshipId: string;
  userUids: string[];
  createdAt: Timestamp;
}

export type NotificationType =
  | 'friend_request'
  | 'room_invite'
  | 'game_start'
  | 'match_result'
  | 'achievement'
  | 'system';

export interface AppNotification {
  notificationId: string;
  userUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  isRead: boolean;
  createdAt: Timestamp;
}

export interface ModerationReport {
  reportId: string;
  reporterUid: string;
  targetType: 'question' | 'user' | 'game';
  targetId: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AchievementDef {
  achievementId: string;
  title: string;
  description: string;
  xpReward: number;
  category: string;
}

export interface PlatformSettings {
  defaultQuestionDurationSec: number;
  maxRoomPlayers: number;
  maintenanceMode: boolean;
  announcement: string;
  updatedBy: string;
  updatedAt: Timestamp;
}

// -----------------------------------------------------------------------------
// Observability & Monitoring Types
// -----------------------------------------------------------------------------

export type LogSeverity = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export type MonitoringServiceName =
  | 'auth'
  | 'users'
  | 'rooms'
  | 'matchmaking'
  | 'gameplay'
  | 'chat'
  | 'rating'
  | 'api'
  | 'firestore'
  | 'frontend'
  | 'functions'
  | 'monitoring';

export type ErrorSource =
  | 'react_frontend'
  | 'firebase_auth'
  | 'firestore'
  | 'cloud_functions'
  | 'backend_api'
  | 'matchmaking'
  | 'game_sync'
  | 'text_chat'
  | 'rating_calc';

export type MetricType =
  | 'api_response'
  | 'firestore_query'
  | 'page_load'
  | 'game_sync'
  | 'matchmaking_duration'
  | 'chat_delivery'
  | 'backend_execution';

export type ActivityCategory =
  | 'auth'
  | 'room'
  | 'game'
  | 'matchmaking'
  | 'chat'
  | 'rating'
  | 'security';

export interface SystemLogEntry {
  logId: string;
  timestamp: Timestamp;
  dateKey: string;
  severity: LogSeverity;
  service: MonitoringServiceName;
  eventName: string;
  uid: string;
  roomId?: string;
  gameId?: string;
  requestId: string;
  errorCode?: string;
  message: string;
  durationMs?: number;
  metadata?: Record<string, string | number | boolean>;
}

export interface SystemMetricEntry {
  metricId: string;
  timestamp: Timestamp;
  dateKey: string;
  metricType: MetricType;
  operation: string;
  durationMs: number;
  isSlow: boolean;
  success: boolean;
  uid: string;
  roomId?: string;
  requestId: string;
}

export interface ErrorReportEntry {
  errorId: string;
  timestamp: Timestamp;
  dateKey: string;
  source: ErrorSource;
  severity: 'WARN' | 'ERROR';
  errorCode: string;
  message: string;
  route: string;
  requestId: string;
  uid: string;
  roomId?: string;
  status: 'open' | 'resolved';
  sentryEventId?: string;
}

export interface UserActivityEntry {
  activityId: string;
  timestamp: Timestamp;
  dateKey: string;
  uid: string;
  username: string;
  eventName: string;
  category: ActivityCategory;
  roomId?: string;
  requestId: string;
  status: 'success' | 'failed' | 'blocked';
}

export interface ServerApiEvent {
  requestId: string;
  timestampMs: number;
  dateKey: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  severity: LogSeverity;
  eventName: string;
  errorCode?: string;
  message: string;
}

export interface ServerTelemetrySnapshot {
  sentryServerConfigured: boolean;
  uptimeSec: number;
  totalApiRequests: number;
  apiErrorCount: number;
  unauthorizedCount: number;
  avgExecutionMs: number;
  slowExecutionCount: number;
  recentEvents: ServerApiEvent[];
}

