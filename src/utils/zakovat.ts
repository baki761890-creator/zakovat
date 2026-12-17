import { Difficulty } from '../types';

export function normalizeAnswer(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/['"`ʻʼ‘’]/g, '')
    .replace(/[.,!?;:()\-_/]/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function evaluateAnswerLocally(
  userAnswer: string,
  canonicalAnswer: string,
  acceptedAnswers: string[] = []
): boolean {
  const normUser = normalizeAnswer(userAnswer);
  if (!normUser) return false;

  const candidates = [canonicalAnswer, ...acceptedAnswers]
    .map(normalizeAnswer)
    .filter((c) => c.length > 0);

  for (const candidate of candidates) {
    if (normUser === candidate) return true;
    // Allow minor typo tolerance for answers >= 5 chars
    if (candidate.length >= 5) {
      const dist = levenshtein(normUser, candidate);
      const threshold = candidate.length >= 10 ? 2 : 1;
      if (dist <= threshold) return true;
    }
  }
  return false;
}

export function pointsForDifficulty(difficulty: Difficulty): number {
  switch (difficulty) {
    case 'easy':
      return 10;
    case 'medium':
      return 15;
    case 'hard':
      return 25;
    case 'expert':
      return 40;
    default:
      return 15;
  }
}

export function calculateLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  // Progressive XP curve: 250 * level
  let level = 1;
  let remaining = Math.max(0, xp);
  while (remaining >= level * 250 && level < 500) {
    remaining -= level * 250;
    level += 1;
  }
  const needed = level * 250;
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
  };
}

export function calculateEloDelta(
  playerRating: number,
  opponentRating: number,
  outcome: 1 | 0.5 | 0,
  kFactor = 32
): number {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  return Math.round(kFactor * (outcome - expected));
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function buildFriendshipId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}
