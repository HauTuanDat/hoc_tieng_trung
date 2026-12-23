import { readSessionToken, saveSessionToken } from './sessionStorage';
import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile } from '../types';

export const STORAGE_KEYS = {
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

export const PUBLIC_FUNNEL_URL = 'https://desktop-qahgffv.tail0a38d5.ts.net';
const MANUAL_SERVER_KEY = STORAGE_KEYS.SERVER_URL + '/manual';

function isPrivateLanUrl(url: string): boolean {
  return /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url);
}

function extractLanHostFromUrlString(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(
    /(?:https?|exp|exps):\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?/i
  );
  return match?.[1] ? `http://${match[1]}:5080` : null;
}

function detectCurrentMetroLanServerUrl(): string | null {
  // 1. React Native 0.88+ Bridgeless TurboModule SourceCode
  try {
    const turboSrc = (TurboModuleRegistry as any)?.get?.('SourceCode');
    const turboUrl: string | undefined =
      turboSrc?.getConstants?.()?.scriptURL || turboSrc?.scriptURL;
    const hit = extractLanHostFromUrlString(turboUrl);
    if (hit) return hit;
  } catch {
    // Ignore
  }

  // 2. Classic NativeModules SourceCode
  try {
    const legacySrc = (NativeModules as any)?.SourceCode;
    const legacyUrl: string | undefined =
      legacySrc?.scriptURL || legacySrc?.getConstants?.()?.scriptURL;
    const hit = extractLanHostFromUrlString(legacyUrl);
    if (hit) return hit;
  } catch {
    // Ignore
  }

  // 3. Hermes / JS bundle stack trace URL (always embeds http://<LAN_IP>:8081/index.bundle on Expo Go)
  try {
    const stack = new Error().stack;
    const hit = extractLanHostFromUrlString(stack);
    if (hit) return hit;
  } catch {
    // Ignore
  }

  return null;
}

function resolveDefaultServerUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!__DEV__) {
    if (envUrl && /^https:\/\/[^\s/?#@]+\/?$/i.test(envUrl)) return envUrl.replace(/\/$/, '');
    if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
    return PUBLIC_FUNNEL_URL;
  }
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
  return detectCurrentMetroLanServerUrl() || PUBLIC_FUNNEL_URL;
}

const DEFAULT_SERVER_URL = resolveDefaultServerUrl();

let cachedServerUrl = DEFAULT_SERVER_URL;
let verifiedMediaServerUrl: string | null = null;
let mediaProbeInFlight: Promise<string | null> | null = null;
const temporarilyFailedBases = new Map<string, number>();
const mediaServerListeners = new Set<() => void>();
let accountId: number | null = null;
export const currentAccountId = () => accountId;
export function localKey(id: number, key: string) {
  return '@mocngu/user/' + id + '/' + key;
}
let cachedToken: string | null = null;
let isHydrated = false;
let offlineCooldownUntil = 0;

export function subscribeMediaServerResolved(cb: () => void): () => void {
  mediaServerListeners.add(cb);
  return () => {
    mediaServerListeners.delete(cb);
  };
}

function notifyMediaServerListeners(): void {
  mediaServerListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore listener error
    }
  });
}

function isBaseTemporarilyFailed(baseUrl: string): boolean {
  const until = temporarilyFailedBases.get(baseUrl);
  if (!until) return false;
  if (Date.now() > until) {
    temporarilyFailedBases.delete(baseUrl);
    return false;
  }
  return true;
}

export function reportMediaUrlFailed(fullOrBaseUrl: string): void {
  const m = (fullOrBaseUrl || '').match(/^https?:\/\/[^/?#]+/i);
  if (!m) return;
  const base = normalizeUrl(m[0]);
  temporarilyFailedBases.set(base, Date.now() + 45_000);
  if (verifiedMediaServerUrl === base) {
    verifiedMediaServerUrl = null;
  }
  void probeFastestMediaServer();
  notifyMediaServerListeners();
}

async function pingHealthFast(baseUrl: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/mobile/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok || (await res.json()).status !== 'ok') throw new Error('bad status');
    return baseUrl;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Races all candidate media/API servers in parallel and locks onto whichever responds 200 OK first
 * (typically 3–10ms on Wi-Fi LAN), healing stale AsyncStorage URLs automatically.
 */
export function probeFastestMediaServer(): Promise<string | null> {
  if (!__DEV__) return Promise.resolve(DEFAULT_SERVER_URL);
  if (mediaProbeInFlight) return mediaProbeInFlight;

  const isHttpsWeb =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:';

  const rawCandidates = [
    detectCurrentMetroLanServerUrl(),
    cachedServerUrl,
    PUBLIC_FUNNEL_URL,
  ].filter((x): x is string => Boolean(x));

  const candidates: string[] = [];
  for (const c of rawCandidates) {
    const norm = normalizeUrl(c);
    if (isHttpsWeb && norm.startsWith('http://')) continue;
    if (!candidates.includes(norm)) candidates.push(norm);
  }

  if (candidates.length === 0) return Promise.resolve(null);

  mediaProbeInFlight = new Promise<string | null>((resolve) => {
    let settled = false;
    let remaining = candidates.length;

    for (const candidate of candidates) {
      const timeout = isPrivateLanUrl(candidate) ? 1100 : 2800;
      pingHealthFast(candidate, timeout)
        .then((winner) => {
          temporarilyFailedBases.delete(winner);
          if (!settled) {
            settled = true;
            // Media probes must never redirect a login or overwrite a chosen API.
            const changed = verifiedMediaServerUrl !== winner;
            verifiedMediaServerUrl = winner;
            if (changed) {
              notifyMediaServerListeners();
            }
            resolve(winner);
          }
        })
        .catch(() => {
          remaining -= 1;
          if (remaining <= 0 && !settled) {
            settled = true;
            resolve(null);
          }
        });
    }
  }).finally(() => {
    mediaProbeInFlight = null;
  });

  return mediaProbeInFlight;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function getCachedToken(): string | null {
  return cachedToken;
}

export function setCachedToken(token: string | null, id: number | null): void {
  accountId = id;
  cachedToken = token;
  if (token) {
    offlineCooldownUntil = 0;
  }
}

export function isServerCoolingDown(): boolean {
  return Date.now() < offlineCooldownUntil;
}

export async function getStoredUser(): Promise<UserProfile | null> {
  const savedUserJson = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_USER);
  if (!savedUserJson) return null;
  try {
    return JSON.parse(savedUserJson) as UserProfile;
  } catch {
    return null;
  }
}

export async function setStoredUser(user: UserProfile | null): Promise<void> {
  if (!user) {
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
}

export async function initApiStorage(): Promise<{
  serverUrl: string;
  token: string | null;
  user: UserProfile | null;
}> {
  const [savedUrl, savedToken, savedUserJson] = await Promise.all([
    AsyncStorage.getItem(MANUAL_SERVER_KEY),
    readSessionToken(),
    AsyncStorage.getItem(STORAGE_KEYS.AUTH_USER),
  ]);

  if (__DEV__) cachedServerUrl = savedUrl && validServerUrl(savedUrl) ? savedUrl : DEFAULT_SERVER_URL;

  // Immediately race LAN vs Funnel in the background (~5ms on Wi-Fi) to guarantee fastest media host
  void probeFastestMediaServer();

  let user: UserProfile | null = null;
  if (savedUserJson) {
    try {
      user = JSON.parse(savedUserJson) as UserProfile;
    } catch {
      user = null;
    }
  }
  if (!user?.isOffline && !savedToken) user = null;
  if ((!user || user.isOffline) && savedToken) await saveSessionToken(null);
  setCachedToken(user && !user.isOffline ? savedToken : null, user?.id ?? null);
  isHydrated = true;
  return { serverUrl: cachedServerUrl, token: cachedToken, user };
}

export function getServerUrl(): string {
  return cachedServerUrl;
}

/**
 * Returns [primaryMediaBaseUrl, fallbackMediaBaseUrl] optimized for <Image> and <AudioPlayer>:
 * When connected via Wi-Fi LAN (e.g. Expo Go on local network or local HTTP web),
 * always prioritizes the local Wi-Fi LAN server first (0ms instant load, never waits on Tailscale DNS),
 * with PUBLIC_FUNNEL_URL kept as automatic fallback when away on 4G/5G.
 */
export function getMediaBaseUrls(): { primary: string; fallback: string | null } {
  if (!__DEV__) return { primary: DEFAULT_SERVER_URL, fallback: null };
  if (!verifiedMediaServerUrl && !mediaProbeInFlight) {
    void probeFastestMediaServer();
  }

  if (Platform.OS === 'web') {
    const isHttpsPage =
      typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const base =
      verifiedMediaServerUrl && !isBaseTemporarilyFailed(verifiedMediaServerUrl)
        ? verifiedMediaServerUrl
        : cachedServerUrl;
    if (isHttpsPage) {
      return {
        primary: base,
        fallback: base !== PUBLIC_FUNNEL_URL ? PUBLIC_FUNNEL_URL : null,
      };
    }
    return {
      primary: base,
      fallback: base !== PUBLIC_FUNNEL_URL ? PUBLIC_FUNNEL_URL : null,
    };
  }

  // Native iOS / Android (Expo Go): pick verified fastest server, else active Metro LAN / known LAN first
  const candidates = [
    verifiedMediaServerUrl,
    detectCurrentMetroLanServerUrl(),
    isPrivateLanUrl(cachedServerUrl) ? cachedServerUrl : null,
    cachedServerUrl,
    PUBLIC_FUNNEL_URL,
  ].filter((x): x is string => Boolean(x));

  const healthy: string[] = [];
  for (const c of candidates) {
    const norm = normalizeUrl(c);
    if (!isBaseTemporarilyFailed(norm) && !healthy.includes(norm)) {
      healthy.push(norm);
    }
  }

  const ordered = healthy.length > 0 ? healthy : [normalizeUrl(candidates[0] || PUBLIC_FUNNEL_URL)];
  return {
    primary: ordered[0],
    fallback: ordered[1] || (ordered[0] !== PUBLIC_FUNNEL_URL ? PUBLIC_FUNNEL_URL : null),
  };
}

function validServerUrl(url: string) {
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) ||
    (__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(url));
}

export async function setServerUrl(url: string): Promise<string> {
  if (!__DEV__) return DEFAULT_SERVER_URL;
  const custom = normalizeUrl(url);
  if (custom && !validServerUrl(custom)) throw new Error('Nhập địa chỉ HTTPS hoặc địa chỉ máy chủ trong mạng nội bộ.');
  if (custom) {
    await readAccountReadiness(custom);
    await AsyncStorage.setItem(MANUAL_SERVER_KEY, custom);
  } else await AsyncStorage.removeItem(MANUAL_SERVER_KEY);
  cachedServerUrl = custom || DEFAULT_SERVER_URL;
  verifiedMediaServerUrl = null;
  offlineCooldownUntil = 0;
  return cachedServerUrl;
}

export function getLocalTodayString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function ensureAuthHydrated(): Promise<void> {
  if (!isHydrated) await initApiStorage();
}

class HttpResponseError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const healthPath = '/api/mobile/health';
const readyPath = healthPath + '/ready';

async function rawFetchWithTimeout<T>(
  baseUrl: string,
  path: string,
  options: RequestInit,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    const sessionAtStart = cachedToken;
    const isAuth = path.startsWith('/api/mobile/auth/');
    if (cachedToken && baseUrl === cachedServerUrl && !isAuth && !path.startsWith(healthPath)) {
      headers.Authorization = `Bearer ${cachedToken}`;
    }
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const text = await response.text();
    if (sessionAtStart !== cachedToken) throw new Error('Phiên đã thay đổi.');
    let payload: ({ message?: unknown } & T) | null = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      let message = typeof payload?.message === 'string' ? payload.message : '';
      if (!message) {
        switch (response.status) {
          case 429:
            message = 'Bạn đã thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.';
            break;
          case 502:
          case 503:
          case 504:
            message = 'Cổng đồng bộ chưa kết nối được máy chủ Mộc Ngữ. Vui lòng thử lại sau hoặc học ngoại tuyến.';
            break;
          default:
            message = response.status === 404 && isAuth
              ? 'Địa chỉ này không có dịch vụ tài khoản Mộc Ngữ. Hãy kiểm tra cấu hình máy chủ.'
              : 'Dịch vụ tạm thời gián đoạn, vui lòng thử lại sau.';
        }
      }
      throw new HttpResponseError(response.status, message);
    }
    offlineCooldownUntil = 0;
    return payload as T;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(path === '/api/mobile/auth/register'
        ? 'Máy chủ phản hồi quá chậm. Hãy thử đăng nhập trước khi gửi lại yêu cầu đăng ký.'
        : 'Máy chủ phản hồi quá chậm. Kiểm tra Wi-Fi hoặc thử lại sau.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 3200
): Promise<T> {
  const requestedSession = cachedToken;
  const ready = isHydrated;
  await ensureAuthHydrated();
  if (ready && requestedSession !== cachedToken) throw new Error('Phiên đã thay đổi.');

  const isAuthOrHealth = path.startsWith('/api/mobile/auth/') || path.startsWith(healthPath);
  if (!isAuthOrHealth && isServerCoolingDown()) {
    throw new Error('Máy chủ đang tạm ngoại tuyến.');
  }

  const primaryUrl = cachedServerUrl;
  const primaryTimeout =
    path.startsWith('/api/mobile/auth/') ? Math.max(10000, timeoutMs) :
    isPrivateLanUrl(primaryUrl) && timeoutMs <= 5000
      ? Math.min(timeoutMs, 1800)
      : timeoutMs;

  try {
    return await rawFetchWithTimeout<T>(
      primaryUrl,
      path,
      options,
      primaryTimeout
    );
  } catch (err) {
    if (err instanceof HttpResponseError) {
      throw err;
    }

    if (path.startsWith('/api/mobile/auth/') &&
        err instanceof Error && /fetch|network|cancel|abort/i.test(err.message)) {
      throw new Error('Không kết nối được máy chủ Mộc Ngữ. Hãy kiểm tra Wi-Fi hoặc dùng chế độ học ngoại tuyến.');
    }
    if (!isAuthOrHealth) {
      offlineCooldownUntil = Date.now() + 12_000;
    }
    throw err;
  }
}

async function readAccountReadiness(base: string) {
  type HealthResponse = { status: string; service: string; demoMode: boolean };
  let payload: HealthResponse;
  try {
    payload = await rawFetchWithTimeout<HealthResponse>(base, readyPath, {}, 5500);
  } catch (err) {
    if (!(err instanceof HttpResponseError)) {
      throw new Error('Không kết nối được máy chủ Mộc Ngữ. Hãy kiểm tra Wi-Fi và địa chỉ máy chủ.');
    }
    if (err.status !== 404) throw err;
    payload = await rawFetchWithTimeout<HealthResponse>(base, healthPath, {}, 3500);
  }
  if (payload?.status !== 'ok' || payload.service !== 'MocNgu.Mobile.UnifiedApi') {
    throw new Error('Địa chỉ này không phản hồi như máy chủ Mộc Ngữ.');
  }
  return payload;
}

export async function checkServerHealth(): Promise<{
  ok: boolean;
  demoMode?: boolean;
  message: string;
}> {
  offlineCooldownUntil = 0;
  try {
    await ensureAuthHydrated();
    const data = await readAccountReadiness(cachedServerUrl);
    return {
      ok: true,
      demoMode: data.demoMode,
      message: data.demoMode ? 'Đã kết nối máy chủ dùng thử.' : 'Đã kết nối dịch vụ tài khoản Mộc Ngữ.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Chưa kết nối được dịch vụ đồng bộ.',
    };
  }
}

export async function readQueue<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

export async function writeQueue<T>(key: string, items: T[]): Promise<void> {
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

export async function getOfflineLearnedSet(id: number): Promise<Set<number>> {
  const raw = await AsyncStorage.getItem(localKey(id, STORAGE_KEYS.OFFLINE_PROGRESS));
  if (!raw) return new Set<number>();
  try {
    return new Set<number>(JSON.parse(raw) as number[]);
  } catch {
    return new Set<number>();
  }
}

export async function getOfflineStudiedDays(id: number): Promise<string[]> {
  const raw = await AsyncStorage.getItem(localKey(id, STORAGE_KEYS.OFFLINE_DAYS));
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}
