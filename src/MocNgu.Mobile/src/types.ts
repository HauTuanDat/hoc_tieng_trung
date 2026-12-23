export type TabKey =
  | 'dashboard'
  | 'vocab'
  | 'practice'
  | 'arena'
  | 'speaking'
  | 'profile'
  | 'chat';

export interface AiChatTurn {
  id: string;
  sender: 'User' | 'AI';
  content: string;
  timeFormatted: string;
  voiceScoreBadge?: string;
}

export interface AiChatResponse {
  status: string;
  reply?: string;
  message?: string;
  timeFormatted?: string;
}

export interface ArenaStandingItem {
  rank: number;
  name: string;
  points: number;
  attempts: number;
  accuracy: string;
  isMe: boolean;
}

export interface ArenaStandingsResponse {
  period: string;
  me: {
    rankText: string;
    points: number;
    matchesPlayed: number;
    accuracyText: string;
  };
  entries: ArenaStandingItem[];
}

export interface ArenaSaveResultPayload {
  matchId: string;
  level: string;
  mode: string;
  totalQuestions: number;
  correctCount: number;
  durationSeconds: number;
  isPractice: boolean;
}

export interface UserProfile {
  id: number;
  username: string;
  email?: string;
  fullName?: string;
  avatarUrl?: string;
  isPremium?: boolean;
  wordsLearnedCount?: number;
  listeningCount?: number;
  speakingCount?: number;
  writingCount?: number;
  readingCount?: number;
  sentenceCount?: number;
  todayWords?: number;
  todayExercises?: number;
  streakDays?: number;
  currentLevel?: string;
  isOffline?: boolean;
}

export interface VocabWord {
  id: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  example?: string | null;
  examplePinyin?: string | null;
  translation?: string | null;
  learned: boolean;
  level?: string;
  orderNumber?: number;
  practiceCount?: number;
  lastPracticed?: string | null;
}

export interface VocabSearchItem extends VocabWord {
  levelNum: number;
  lessonPage: number;
  lessonTitle: string;
}

export interface LessonCatalogItem {
  page: number;
  title: string;
  totalWords: number;
  learnedWords: number;
  stageLabel?: string;
  goal?: string;
}

export interface LessonResponse {
  level: number;
  page: number;
  lastPage: number;
  total: number;
  learnedInLevel?: number;
  lessonTitle?: string;
  words: VocabWord[];
}

export interface LevelSummary {
  level: number;
  title: string;
  totalWords: number;
  totalPages: number;
  learnedWords: number;
  activeLessonPage?: number;
  activeLessonTitle?: string;
  activeLessonLearned?: number;
  activeLessonTotal?: number;
}

export interface DashboardResponse {
  user: UserProfile;
  demoMode: boolean;
  streakDays: number;
  todayWords?: number;
  todayExercises?: number;
  learnedToday: boolean;
  studiedDates: string[];
  challengeWord: {
    hanzi: string;
    pinyin: string;
    meaning: string;
  };
  levels: LevelSummary[];
}

export interface CriterionScore {
  score: number | null;
  maximum: number;
  evaluated?: number;
  targets?: number;
}

export interface SyllableFeedback {
  hanzi?: string | null;
  pinyin?: string | null;
  target: string;
  outcome: string;
  tone?: number | null;
  toneFeedback?: string | null;
  feedback: string;
  detected?: string;
  segmentFeedback?: string;
  toneDetail?: string;
  practiceTip?: string;
  coachNote?: string;
}

export interface PronunciationResult {
  status: string;
  message: string;
  totalScore?: number | null;
  estimatedScore?: number | null;
  isEstimated?: boolean;
  scoreLower?: number | null;
  scoreUpper?: number | null;
  toneCap?: boolean;
  preferredTranscript?: string | null;
  heardPinyin?: string | null;
  paceFeedback?: string | null;
  prosodyText?: string | null;
  scores?: {
    initials: CriterionScore;
    finals: CriterionScore;
    tones: CriterionScore;
    syllables: CriterionScore;
    naturalness: CriterionScore;
  } | null;
  syllables?: SyllableFeedback[] | null;
}
