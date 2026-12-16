import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AiChatResponse,
  AiChatTurn,
  DashboardResponse,
  LessonCatalogItem,
  LessonResponse,
  PronunciationResult,
  UserProfile,
  VocabWord,
} from '../types';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';

const STORAGE_KEYS = {
  SERVER_URL: '@mocngu/serverUrl',
  AUTH_TOKEN: '@mocngu/authToken',
  AUTH_USER: '@mocngu/authUser',
  OFFLINE_PROGRESS: '@mocngu/offlineLearnedIds',
  OFFLINE_DAYS: '@mocngu/offlineDays',
};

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
    return `http://${window.location.hostname}:5080`;
  }
  try {
    const scriptUrl: string | undefined =
      (NativeModules as any)?.SourceCode?.scriptURL;
    if (scriptUrl) {
      const hostMatch = scriptUrl.match(/^[a-zA-Z]+:\/\/([^/:?#]+)/);
      if (hostMatch?.[1] && hostMatch[1] !== 'localhost') {
        return `http://${hostMatch[1]}:5080`;
      }
    }
  } catch {
    // Fall back below
  }
  return 'http://192.168.0.102:5080';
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

  if (savedUrl) cachedServerUrl = normalizeUrl(savedUrl);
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
    if (savedUrl) cachedServerUrl = normalizeUrl(savedUrl);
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
  if (!user.isOffline && cachedToken) {
    try {
      const serverLesson = await fetchJson<LessonResponse>(
        `/api/mobile/lessons/${level}?page=${page}`
      );
      if (serverLesson.words.length > 0) {
        return serverLesson;
      }
    } catch {
      // Fallback to built-in vocabulary pack when offline
    }
  }

  const learnedSet = await getOfflineLearnedSet();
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
  learned: boolean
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
        body: JSON.stringify({ wordId, level, learned }),
      });
    } catch {
      // Preserved locally
    }
  }
}

export async function recordSkillActivity(
  user: UserProfile,
  skill: 'Quiz' | 'Sentence' | 'Handwriting' | 'Listening' | 'Reading',
  correct?: number,
  total?: number,
  itemKey?: string
): Promise<void> {
  if (user.isOffline || !cachedToken) return;
  try {
    await fetchJson('/api/mobile/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skill, correct, total, itemKey }),
    });
  } catch {
    // Non-blocking telemetry
  }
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
