import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AiChatResponse,
  AiChatTurn,
  ArenaSaveResultPayload,
  ArenaStandingsResponse,
  DashboardResponse,
  LessonCatalogItem,
  LessonResponse,
  PronunciationResult,
  UserProfile,
  VocabSearchItem,
  VocabWord,
} from '../types';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';

const STORAGE_KEYS = {
  SERVER_URL: '@mocngu/serverUrl',
  AUTH_TOKEN: '@mocngu/authToken',
  AUTH_USER: '@mocngu/authUser',
  OFFLINE_PROGRESS: '@mocngu/offlineLearnedIds',
  OFFLINE_DAYS: '@mocngu/offlineDays',
  OFFLINE_ARENA: '@mocngu/offlineArenaStats',
  PENDING_PROGRESS_SYNC: '@mocngu/pendingProgressSync_v1',
  PENDING_ARENA_SYNC: '@mocngu/pendingArenaSync_v1',
  PENDING_ACTIVITY_SYNC: '@mocngu/pendingActivitySync_v1',
  LESSON_CACHE_PREFIX: '@mocngu/lessonCache_v1_',
};

interface PendingProgressItem {
  wordId: number;
  level: number;
  learned: boolean;
  hanzi?: string;
}

interface PendingActivityItem {
  skill: string;
  correct?: number;
  total?: number;
  itemKey?: string;
}

let syncInFlight: Promise<void> | null = null;

async function readQueue<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue<T>(key: string, items: T[]): Promise<void> {
  try {
    if (items.length === 0) {
      await AsyncStorage.removeItem(key);
    } else {
      await AsyncStorage.setItem(key, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota error
  }
}

async function enqueuePendingProgress(item: PendingProgressItem): Promise<void> {
  const queue = await readQueue<PendingProgressItem>(
    STORAGE_KEYS.PENDING_PROGRESS_SYNC
  );
  const filtered = queue.filter(
    (q) =>
      !(
        q.level === item.level &&
        ((item.hanzi && q.hanzi === item.hanzi) || q.wordId === item.wordId)
      )
  );
  filtered.push(item);
  await writeQueue(STORAGE_KEYS.PENDING_PROGRESS_SYNC, filtered.slice(-300));
}

async function enqueuePendingArena(
  payload: ArenaSaveResultPayload
): Promise<void> {
  const queue = await readQueue<ArenaSaveResultPayload>(
    STORAGE_KEYS.PENDING_ARENA_SYNC
  );
  if (!queue.some((q) => q.matchId === payload.matchId)) {
    queue.push(payload);
    await writeQueue(STORAGE_KEYS.PENDING_ARENA_SYNC, queue.slice(-100));
  }
}

async function enqueuePendingActivity(
  item: PendingActivityItem
): Promise<void> {
  const queue = await readQueue<PendingActivityItem>(
    STORAGE_KEYS.PENDING_ACTIVITY_SYNC
  );
  queue.push(item);
  await writeQueue(STORAGE_KEYS.PENDING_ACTIVITY_SYNC, queue.slice(-150));
}

export async function flushPendingOfflineSync(): Promise<void> {
  await ensureAuthHydrated();
  if (!cachedToken) return;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      // 1. Flush queued vocabulary progress
      const progQueue = await readQueue<PendingProgressItem>(
        STORAGE_KEYS.PENDING_PROGRESS_SYNC
      );
      if (progQueue.length > 0) {
        let sentProg = 0;
        for (const item of progQueue) {
          try {
            await fetchJson('/api/mobile/progress', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(item),
            });
            sentProg++;
          } catch {
            break;
          }
        }
        await writeQueue(
          STORAGE_KEYS.PENDING_PROGRESS_SYNC,
          progQueue.slice(sentProg)
        );
      }

      // 2. Flush queued skill activities
      const actQueue = await readQueue<PendingActivityItem>(
        STORAGE_KEYS.PENDING_ACTIVITY_SYNC
      );
      if (actQueue.length > 0) {
        let sentCount = 0;
        for (const act of actQueue) {
          try {
            await fetchJson('/api/mobile/activity', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(act),
            });
            sentCount++;
          } catch {
            break;
          }
        }
        await writeQueue(
          STORAGE_KEYS.PENDING_ACTIVITY_SYNC,
          actQueue.slice(sentCount)
        );
      }

      // 3. Flush queued ranked Arena matches (idempotent by matchId GUID)
      const arenaQueue = await readQueue<ArenaSaveResultPayload>(
        STORAGE_KEYS.PENDING_ARENA_SYNC
      );
      if (arenaQueue.length > 0) {
        let sentArena = 0;
        for (const match of arenaQueue) {
          try {
            await fetchJson('/api/mobile/arena/result', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(match),
            });
            sentArena++;
          } catch {
            break;
          }
        }
        await writeQueue(
          STORAGE_KEYS.PENDING_ARENA_SYNC,
          arenaQueue.slice(sentArena)
        );
      }
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

const PUBLIC_FUNNEL_URL = 'https://desktop-qahgffv.tail0a38d5.ts.net';

function resolveDefaultServerUrl(): string {
  const envUrl = (globalThis as any)?.process?.env?.EXPO_PUBLIC_API_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location?.hostname
  ) {
    const port = window.location.port;
    if (
      window.location.protocol === 'https:' ||
      (port !== '8081' && port !== '19006')
    ) {
      return window.location.origin.replace(/\/+$/, '');
    }
    return `http://${window.location.hostname}:5080`;
  }
  try {
    const scriptUrl: string | undefined =
      (NativeModules as any)?.SourceCode?.scriptURL;
    if (scriptUrl) {
      const hostMatch = scriptUrl.match(/^[a-zA-Z]+:\/\/([^/:?#]+)/);
      if (hostMatch?.[1] && hostMatch[1] !== 'localhost') {
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostMatch[1])) {
          return `http://${hostMatch[1]}:5080`;
        }
      }
    }
  } catch {
    // Fall back below
  }
  return PUBLIC_FUNNEL_URL;
}

const DEFAULT_SERVER_URL = resolveDefaultServerUrl();

let cachedServerUrl = DEFAULT_SERVER_URL;
let cachedToken: string | null = null;

export async function initApiStorage(): Promise<{
  serverUrl: string;
  token: string | null;
  user: UserProfile | null;
}> {
  const [savedUrl, savedToken, savedUserJson] = await Promise.all([
    AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL),
    AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN),
    AsyncStorage.getItem(STORAGE_KEYS.AUTH_USER),
  ]);

  if (savedUrl) {
    const norm = normalizeUrl(savedUrl);
    const isMixedContent =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location?.protocol === 'https:' &&
      norm.startsWith('http://');
    if (!isMixedContent) {
      cachedServerUrl = norm;
    }
  }
  cachedToken = savedToken;

  let user: UserProfile | null = null;
  if (savedUserJson) {
    try {
      user = JSON.parse(savedUserJson) as UserProfile;
    } catch {
      user = null;
    }
  }
  return { serverUrl: cachedServerUrl, token: cachedToken, user };
}

export function getServerUrl(): string {
  return cachedServerUrl;
}

export async function setServerUrl(url: string): Promise<string> {
  cachedServerUrl = normalizeUrl(url || DEFAULT_SERVER_URL);
  await AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, cachedServerUrl);
  return cachedServerUrl;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function getLocalTodayString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function ensureAuthHydrated(): Promise<void> {
  if (!cachedToken) {
    const [savedUrl, savedToken] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL),
      AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN),
    ]);
    if (savedUrl) {
    const norm = normalizeUrl(savedUrl);
    const isMixedContent =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.location?.protocol === 'https:' &&
      norm.startsWith('http://');
    if (!isMixedContent) {
      cachedServerUrl = norm;
    }
  }
    if (savedToken) cachedToken = savedToken;
  }
}

async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<T> {
  await ensureAuthHydrated();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    if (cachedToken) {
      headers.Authorization = `Bearer ${cachedToken}`;
    }
    const response = await fetch(`${cachedServerUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const text = await response.text();
    let payload: any = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      throw new Error(
        payload?.message || 'Dịch vụ tạm thời gián đoạn, vui lòng thử lại sau.'
      );
    }
    return payload as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkServerHealth(): Promise<{
  ok: boolean;
  demoMode?: boolean;
  message: string;
}> {
  try {
    const data = await fetchJson<{ status: string; demoMode: boolean }>(
      '/api/mobile/health',
      {},
      5000
    );
    return {
      ok: data.status === 'ok',
      demoMode: data.demoMode,
      message: 'Đồng bộ dữ liệu Mộc Ngữ hoạt động ổn định.',
    };
  } catch {
    return {
      ok: false,
      message:
        'Chưa kết nối được dịch vụ đồng bộ. Hãy kiểm tra Wi-Fi hoặc dùng chế độ ngoại tuyến.',
    };
  }
}

export async function loginAccount(
  usernameOrEmail: string,
  password: string
): Promise<UserProfile> {
  const res = await fetchJson<{ token: string; user: UserProfile }>(
    '/api/mobile/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameOrEmail, password }),
    }
  );
  cachedToken = res.token;
  await AsyncStorage.multiSet([
    [STORAGE_KEYS.AUTH_TOKEN, res.token],
    [STORAGE_KEYS.AUTH_USER, JSON.stringify(res.user)],
  ]);
  await flushPendingOfflineSync();
  return res.user;
}

export async function registerAccount(
  usernameOrEmail: string,
  password: string,
  fullName?: string
): Promise<UserProfile> {
  const res = await fetchJson<{ token: string; user: UserProfile }>(
    '/api/mobile/auth/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: usernameOrEmail,
        email: usernameOrEmail.includes('@') ? usernameOrEmail : undefined,
        fullName,
        password,
      }),
    }
  );
  cachedToken = res.token;
  await AsyncStorage.multiSet([
    [STORAGE_KEYS.AUTH_TOKEN, res.token],
    [STORAGE_KEYS.AUTH_USER, JSON.stringify(res.user)],
  ]);
  await flushPendingOfflineSync();
  return res.user;
}

export async function startOfflineSession(): Promise<UserProfile> {
  const guest: UserProfile = {
    id: 0,
    username: 'hocvien_offline',
    fullName: 'Học viên Mộc Ngữ',
    email: 'offline@mocngu.edu.vn',
    currentLevel: 'HSK 1',
    isOffline: true,
  };
  cachedToken = null;
  await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  await AsyncStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(guest));
  return guest;
}

export async function logoutSession(): Promise<void> {
  cachedToken = null;
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.AUTH_TOKEN,
    STORAGE_KEYS.AUTH_USER,
  ]);
}

async function getOfflineLearnedSet(): Promise<Set<number>> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_PROGRESS);
  if (!raw) return new Set<number>();
  try {
    return new Set<number>(JSON.parse(raw) as number[]);
  } catch {
    return new Set<number>();
  }
}

async function getOfflineStudiedDays(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_DAYS);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export async function fetchDashboard(
  user: UserProfile
): Promise<DashboardResponse> {
  if (!user.isOffline && cachedToken) {
    try {
      await flushPendingOfflineSync();
      const remote = await fetchJson<DashboardResponse>('/api/mobile/dashboard');
      if (remote.user) {
        await AsyncStorage.setItem(
          STORAGE_KEYS.AUTH_USER,
          JSON.stringify(remote.user)
        );
      }
      return remote;
    } catch {
      // Fallback to local summary if server temporarily unreachable
    }
  }

  const learnedSet = await getOfflineLearnedSet();
  const studiedDates = await getOfflineStudiedDays();
  const today = getLocalTodayString();
  const learnedToday = studiedDates.includes(today);

  const levels = [1, 2, 3, 4, 5, 6].map((lv) => {
    const words = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    const learnedCount = words.filter((w) => learnedSet.has(w.id)).length;
    return {
      level: lv,
      title: `HSK ${lv}`,
      totalWords: words.length,
      totalPages: 1,
      learnedWords: learnedCount,
    };
  });

  return {
    user: {
      ...user,
      wordsLearnedCount: learnedSet.size,
      streakDays: studiedDates.length > 0 ? Math.max(1, studiedDates.length) : 0,
    },
    demoMode: true,
    streakDays: studiedDates.length > 0 ? Math.max(1, studiedDates.length) : 0,
    learnedToday,
    studiedDates,
    challengeWord: {
      hanzi: '家庭',
      pinyin: 'jiātíng',
      meaning: 'Gia đình',
    },
    levels,
  };
}

export async function fetchLesson(
  user: UserProfile,
  level: number,
  page = 1
): Promise<LessonResponse> {
  const cacheKey = `${STORAGE_KEYS.LESSON_CACHE_PREFIX}${level}_${page}`;
  if (!user.isOffline && cachedToken) {
    try {
      const serverLesson = await fetchJson<LessonResponse>(
        `/api/mobile/lessons/${level}?page=${page}`
      );
      if (serverLesson.words.length > 0) {
        AsyncStorage.setItem(cacheKey, JSON.stringify(serverLesson)).catch(
          () => {}
        );
        return serverLesson;
      }
    } catch {
      // Fall through to cached online lesson or built-in vocabulary pack
    }
  }

  const learnedSet = await getOfflineLearnedSet();
  try {
    const cachedRaw = await AsyncStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cachedLesson = JSON.parse(cachedRaw) as LessonResponse;
      if (cachedLesson?.words?.length > 0) {
        return {
          ...cachedLesson,
          words: cachedLesson.words.map((w) => ({
            ...w,
            learned: w.learned || learnedSet.has(w.id),
          })),
        };
      }
    }
  } catch {
    // Ignore corrupted lesson cache
  }

  const baseWords = OFFLINE_VOCAB_BY_LEVEL[level] || [];
  const words: VocabWord[] = baseWords.map((w, i) => ({
    ...w,
    level: `HSK ${level}`,
    orderNumber: i + 1,
    learned: learnedSet.has(w.id),
  }));

  return {
    level,
    page: 1,
    lastPage: 1,
    total: words.length,
    learnedInLevel: words.filter((w) => w.learned).length,
    lessonTitle: 'Bài 1: Từ vựng cơ bản',
    words,
  };
}

export async function fetchLessonCatalog(
  user: UserProfile,
  level: number,
  fallbackLastPage = 1
): Promise<LessonCatalogItem[]> {
  await ensureAuthHydrated();
  if (!user.isOffline && cachedToken) {
    try {
      const res = await fetchJson<{
        level: number;
        totalLessons: number;
        lessons: LessonCatalogItem[];
      }>(`/api/mobile/lessons/${level}/catalog`);
      if (res.lessons && res.lessons.length > 0) {
        return res.lessons;
      }
    } catch {
      // Fallback below
    }
  }
  return Array.from({ length: Math.max(1, fallbackLastPage) }, (_, idx) => ({
    page: idx + 1,
    title: `Bài ${idx + 1}`,
    totalWords: 15,
    learnedWords: 0,
  }));
}

export async function toggleWordLearned(
  user: UserProfile,
  wordId: number,
  level: number,
  learned: boolean,
  hanzi?: string
): Promise<void> {
  const learnedSet = await getOfflineLearnedSet();
  if (learned) learnedSet.add(wordId);
  else learnedSet.delete(wordId);
  await AsyncStorage.setItem(
    STORAGE_KEYS.OFFLINE_PROGRESS,
    JSON.stringify(Array.from(learnedSet))
  );

  if (learned) {
    const today = getLocalTodayString();
    const days = await getOfflineStudiedDays();
    if (!days.includes(today)) {
      days.push(today);
      await AsyncStorage.setItem(
        STORAGE_KEYS.OFFLINE_DAYS,
        JSON.stringify(days)
      );
    }
  }

  if (!user.isOffline && cachedToken) {
    try {
      await fetchJson('/api/mobile/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wordId, level, learned, hanzi }),
      });
      return;
    } catch {
      // Queue below so progress syncs automatically once network returns
    }
  }

  await enqueuePendingProgress({ wordId, level, learned, hanzi });
}

export async function recordSkillActivity(
  user: UserProfile,
  skill: 'Quiz' | 'Sentence' | 'Handwriting' | 'Listening' | 'Reading',
  correct?: number,
  total?: number,
  itemKey?: string
): Promise<void> {
  if (!user.isOffline && cachedToken) {
    try {
      await fetchJson('/api/mobile/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skill, correct, total, itemKey }),
      });
      return;
    } catch {
      // Queue below on transient connection drop
    }
  }
  await enqueuePendingActivity({ skill, correct, total, itemKey });
}

export async function fetchArenaStandings(
  user: UserProfile,
  period: 'week' | 'month' | 'all' = 'week'
): Promise<ArenaStandingsResponse> {
  await ensureAuthHydrated();
  if (!user.isOffline && cachedToken) {
    try {
      return await fetchJson<ArenaStandingsResponse>(
        `/api/mobile/arena/standings?period=${encodeURIComponent(period)}`
      );
    } catch {
      // Fall through to offline stats
    }
  }

  const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_ARENA);
  const local = raw
    ? (JSON.parse(raw) as { points: number; matches: number; total: number })
    : { points: 0, matches: 0, total: 0 };
  const acc =
    local.total > 0
      ? `${((100 * local.points) / local.total).toFixed(1)}%`
      : '—';
  const myName = `${user.fullName || user.username || 'Người học'} (Bạn)`;
  return {
    period,
    me: {
      rankText: local.points > 0 ? '#1' : '—',
      points: local.points,
      matchesPlayed: local.matches,
      accuracyText: acc,
    },
    entries:
      local.points > 0
        ? [
            {
              rank: 1,
              name: myName,
              points: local.points,
              attempts: local.matches,
              accuracy: acc,
              isMe: true,
            },
          ]
        : [],
  };
}

export async function saveArenaMatchResult(
  user: UserProfile,
  payload: ArenaSaveResultPayload
): Promise<void> {
  await ensureAuthHydrated();

  if (!payload.isPractice && payload.totalQuestions > 0) {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_ARENA);
      const local = raw
        ? (JSON.parse(raw) as { points: number; matches: number; total: number })
        : { points: 0, matches: 0, total: 0 };
      local.points += Math.max(0, payload.correctCount);
      local.matches += 1;
      local.total += payload.totalQuestions;
      await AsyncStorage.setItem(
        STORAGE_KEYS.OFFLINE_ARENA,
        JSON.stringify(local)
      );
    } catch {
      // Ignore local cache error
    }
  }

  if (!user.isOffline && cachedToken) {
    try {
      await flushPendingOfflineSync();
      await fetchJson('/api/mobile/arena/result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return;
    } catch {
      // Queue below so ranked match points sync automatically once Wi-Fi returns
    }
  }

  if (!payload.isPractice && payload.totalQuestions > 0) {
    await enqueuePendingArena(payload);
  }
}

function foldSearchClient(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[üÜ]/g, 'u')
    .toLowerCase()
    .trim();
}

export async function searchVocabulary(
  user: UserProfile,
  query: string,
  options?: { level?: number; onlyLearned?: boolean; limit?: number }
): Promise<VocabSearchItem[]> {
  await ensureAuthHydrated();
  const cleanQ = (query || '').trim();
  const onlyLearned = Boolean(options?.onlyLearned);
  const levelFilter = options?.level;
  const limit = options?.limit ?? 40;

  if (!cleanQ && !onlyLearned) return [];

  if (!user.isOffline && cachedToken) {
    try {
      const params = new URLSearchParams();
      if (cleanQ) params.set('q', cleanQ);
      if (levelFilter && levelFilter >= 1 && levelFilter <= 6) {
        params.set('level', String(levelFilter));
      }
      if (onlyLearned) params.set('onlyLearned', 'true');
      params.set('limit', String(limit));

      const res = await fetchJson<{
        total: number;
        items: VocabSearchItem[];
      }>(`/api/mobile/vocab/search?${params.toString()}`);
      return res.items || [];
    } catch {
      // Fall back to local offline search below
    }
  }

  const learnedSet = await getOfflineLearnedSet();
  const foldedQ = foldSearchClient(cleanQ);
  const compactQ = foldedQ.replace(/\s+/g, '');
  const levels =
    levelFilter && levelFilter >= 1 && levelFilter <= 6
      ? [levelFilter]
      : [1, 2, 3, 4, 5, 6];

  const results: VocabSearchItem[] = [];
  for (const lv of levels) {
    const words = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    for (const w of words) {
      const isLearned = learnedSet.has(w.id);
      if (onlyLearned && !isLearned) continue;

      if (cleanQ) {
        const matchHz = w.hanzi.includes(cleanQ);
        const matchPy = foldSearchClient(w.pinyin)
          .replace(/\s+/g, '')
          .includes(compactQ);
        const matchVi = foldSearchClient(w.meaning).includes(foldedQ);
        if (!matchHz && !matchPy && !matchVi) continue;
      }

      results.push({
        ...w,
        learned: isLearned,
        level: `HSK ${lv}`,
        levelNum: lv,
        lessonPage: 1,
        lessonTitle: `HSK ${lv} · Từ vựng cơ bản`,
      });
      if (results.length >= limit) return results;
    }
  }
  return results;
}

export async function updateUserProfile(
  user: UserProfile,
  fullName: string,
  email?: string
): Promise<{ message: string; user: UserProfile }> {
  await ensureAuthHydrated();
  const trimmedName = fullName.trim();
  if (trimmedName.length < 2) {
    throw new Error('Họ và tên cần có ít nhất 2 ký tự.');
  }

  if (user.isOffline || !cachedToken) {
    const updated: UserProfile = {
      ...user,
      fullName: trimmedName,
      email: email?.trim() || user.email,
    };
    await AsyncStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(updated));
    return { message: 'Đã cập nhật tên hiển thị trên thiết bị!', user: updated };
  }

  const res = await fetchJson<{ message: string; user: UserProfile }>(
    '/api/mobile/profile/update',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: trimmedName, email: email?.trim() }),
    }
  );
  if (res.user) {
    await AsyncStorage.setItem(
      STORAGE_KEYS.AUTH_USER,
      JSON.stringify(res.user)
    );
  }
  return res;
}

export async function changeUserPassword(
  oldPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  await ensureAuthHydrated();
  if (!cachedToken) {
    throw new Error(
      'Bạn cần đăng nhập tài khoản trực tuyến để đổi mật khẩu đồng bộ.'
    );
  }
  return fetchJson<{ message: string }>('/api/mobile/profile/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
}

export async function sendAiChatMessage(
  prompt: string,
  history: Pick<AiChatTurn, 'sender' | 'content'>[]
): Promise<AiChatResponse> {
  await ensureAuthHydrated();
  if (!cachedToken) {
    throw new Error(
      'Bạn cần đăng nhập tài khoản đồng bộ để trò chuyện trực tiếp với Trợ lý AI Mộc Ngữ.'
    );
  }

  try {
    return await fetchJson<AiChatResponse>(
      '/api/mobile/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: history.slice(-6),
        }),
      },
      60000
    );
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        'Trợ lý AI phản hồi hơi lâu. Bạn hãy thử đặt câu hỏi ngắn gọn hơn nhé.'
      );
    }
    throw new Error(
      err?.message ||
        'Chưa kết nối được Trợ lý AI. Bạn vui lòng kiểm tra mạng Wi-Fi rồi thử lại nhé.'
    );
  }
}

export async function uploadPronunciationRecording(
  hanzi: string,
  pinyin: string,
  recordingUri: string,
  levelName = 'HSK 1',
  sentenceMode = false
): Promise<PronunciationResult> {
  await ensureAuthHydrated();
  if (!cachedToken) {
    throw new Error(
      'Bạn cần đăng nhập tài khoản kết nối Server trên máy tính để chấm điểm phát âm AI.'
    );
  }

  const formData = new FormData();
  formData.append('hanzi', hanzi);
  formData.append('pinyin', pinyin);
  formData.append('level', levelName);
  formData.append('sentenceMode', sentenceMode ? 'true' : 'false');

  const url = `${cachedServerUrl}/api/mobile/pronunciation/assess`;

  if (Platform.OS === 'web') {
    const blobResponse = await fetch(recordingUri);
    const blob = await blobResponse.blob();
    formData.append('recording', blob, 'recording.webm');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${cachedToken}`,
        },
        body: formData,
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data?.message || `Lỗi chấm phát âm (${response.status})`
        );
      }
      return data as PronunciationResult;
    } finally {
      clearTimeout(timer);
    }
  }

  // Native iOS / Android: Use React Native's XMLHttpRequest (RCTNetworking)
  // because Expo SDK 58's global WinterCG `expo/fetch` does not support
  // `{ uri, name, type }` local file parts in FormData.
  const cleanUri = recordingUri.split('?')[0];
  const extMatch = cleanUri.match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.m4a';
  const mimeType =
    ext === '.wav'
      ? 'audio/wav'
      : ext === '.3gp'
      ? 'audio/3gpp'
      : ext === '.caf'
      ? 'audio/x-caf'
      : 'audio/mp4';

  formData.append('recording', {
    uri: recordingUri,
    name: `mobile-speech${ext}`,
    type: mimeType,
  } as any);

  const token = cachedToken;
  return new Promise<PronunciationResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 40000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.onload = () => {
      let payload: any = null;
      if (xhr.responseText) {
        try {
          payload = JSON.parse(xhr.responseText);
        } catch {
          payload = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload) {
        resolve(payload as PronunciationResult);
        return;
      }

      if (xhr.status === 401) {
        reject(
          new Error(
            'Phiên đăng nhập đã hết hạn. Bạn vui lòng sang mục Cá nhân bấm Đăng xuất rồi đăng nhập lại nhé.'
          )
        );
        return;
      }

      reject(
        new Error(
          payload?.message || `Lỗi máy chủ chấm phát âm (${xhr.status})`
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Chưa gửi được bản thu âm. Bạn hãy kiểm tra kết nối mạng Wi-Fi rồi thử lại nhé.'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new Error(
          'Quá thời gian chờ máy chủ chấm điểm (40 giây). Bạn hãy thử bấm đọc lại nhé.'
        )
      );
    };

    xhr.send(formData);
  });
}
