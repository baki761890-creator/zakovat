import { AchievementDef, Difficulty, GameFormat, QuestionCategory } from '../types';

export const BOOTSTRAP_ADMIN_EMAIL = 'muxmammad@gmail.com';

export const QUESTION_CATEGORIES: QuestionCategory[] = [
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
];

export const DIFFICULTIES: { value: Difficulty; label: string; points: number }[] = [
  { value: 'easy', label: 'Easy', points: 10 },
  { value: 'medium', label: 'Medium', points: 15 },
  { value: 'hard', label: 'Hard', points: 25 },
  { value: 'expert', label: 'Expert', points: 40 },
];

export const GAME_FORMATS: {
  value: GameFormat;
  label: string;
  teamSize: number;
  maxPlayers: number;
  description: string;
}[] = [
  { value: '1x1', label: '1x1 Duel', teamSize: 1, maxPlayers: 2, description: 'Head-to-head intellectual duel (2 players)' },
  { value: '2x2', label: '2x2 Squad', teamSize: 2, maxPlayers: 4, description: 'Two teams of two thinkers (4 players)' },
  { value: '3x3', label: '3x3 Trio', teamSize: 3, maxPlayers: 6, description: 'Classic tactical trio format (6 players)' },
  { value: '4x4', label: '4x4 Quartet', teamSize: 4, maxPlayers: 8, description: 'Full debate table teams (8 players)' },
  { value: '5x5', label: '5x5 Championship', teamSize: 5, maxPlayers: 10, description: 'Official Zakovat championship format (10 players)' },
];

export const DEFAULT_AVATAR_PATH = '/src/assets/images/avatar_scholar_emblem_1796647200325.jpg';

export const HERO_ARENA_IMAGE = '/src/assets/images/hero_zakovat_arena_1796647199828.jpg';
export const MODE_TEAM_IMAGE = '/src/assets/images/mode_team_battle_1796647199943.jpg';
export const MODE_BOT_IMAGE = '/src/assets/images/mode_ai_bot_1796647200641.jpg';

export const PRESET_AVATARS = [
  '/src/assets/images/avatar_scholar_emblem_1796647200325.jpg',
  'https://api.dicebear.com/9.x/shapes/svg?seed=ZakovatOwl&backgroundColor=0f172a',
  'https://api.dicebear.com/9.x/shapes/svg?seed=Samarkand&backgroundColor=0f172a',
  'https://api.dicebear.com/9.x/shapes/svg?seed=Bukhara&backgroundColor=0f172a',
  'https://api.dicebear.com/9.x/shapes/svg?seed=Khwarizmi&backgroundColor=0f172a',
  'https://api.dicebear.com/9.x/shapes/svg?seed=Ulugbek&backgroundColor=0f172a',
];

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  {
    achievementId: 'first_victory',
    title: 'First Victory',
    description: 'Win your first competitive multiplayer or ranked match.',
    xpReward: 100,
    category: 'Combat',
  },
  {
    achievementId: 'bot_slayer',
    title: 'Algorithm Breaker',
    description: 'Defeat the AI Bot on Hard or Expert difficulty.',
    xpReward: 150,
    category: 'Practice',
  },
  {
    achievementId: 'ten_matches',
    title: 'Seasoned Thinker',
    description: 'Complete 10 multiplayer matches on Zakovat Online.',
    xpReward: 200,
    category: 'Milestone',
  },
  {
    achievementId: 'rating_1400',
    title: 'Grand Scholar',
    description: 'Reach a competitive rating of 1400 or higher.',
    xpReward: 250,
    category: 'Ranked',
  },
  {
    achievementId: 'question_author',
    title: 'Knowledge Architect',
    description: 'Submit a question to the community question bank.',
    xpReward: 75,
    category: 'Community',
  },
  {
    achievementId: 'team_captain',
    title: 'Table Captain',
    description: 'Host an online multiplayer team battle room.',
    xpReward: 80,
    category: 'Social',
  },
];

export const BOT_DIFFICULTY_PROFILES: Record<
  Difficulty,
  {
    name: string;
    accuracy: number;
    minResponseMs: number;
    maxResponseMs: number;
    description: string;
  }
> = {
  easy: {
    name: 'Novice Automaton',
    accuracy: 0.45,
    minResponseMs: 3200,
    maxResponseMs: 6500,
    description: 'Deliberate pace with foundational trivia knowledge (~45% accuracy).',
  },
  medium: {
    name: 'Club Contender',
    accuracy: 0.65,
    minResponseMs: 2400,
    maxResponseMs: 5200,
    description: 'Balanced club-level competitor (~65% accuracy).',
  },
  hard: {
    name: 'National Master',
    accuracy: 0.82,
    minResponseMs: 1800,
    maxResponseMs: 4000,
    description: 'Sharp analytical recall and fast deduction (~82% accuracy).',
  },
  expert: {
    name: 'Grandmaster Oracle',
    accuracy: 0.93,
    minResponseMs: 1200,
    maxResponseMs: 3000,
    description: 'Championship-grade precision across all disciplines (~93% accuracy).',
  },
};
