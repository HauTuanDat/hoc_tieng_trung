import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AiChatResponse,
  AiChatTurn,
  ArenaSaveResultPayload,
  ArenaStandingsResponse,
  PronunciationResult,
  UserProfile,
} from '../types';
import {
  STORAGE_KEYS,
  localKey,
  currentAccountId,
  ensureAuthHydrated,
  fetchJson,
  getCachedToken,
  getServerUrl,
} from './storageAndClient';
import { enqueuePendingArena, flushPendingOfflineSync } from './offlineSync';
import {
  dedupeRequest,
  getStandingsCacheEntry,
  isCacheFresh,
  markStatsCacheStale,
  setCachedStandings,
} from './memoryCache';

async function loadStandingsRemoteOrLocal(
  user: UserProfile,
  period: 'week' | 'month' | 'all'
): Promise<ArenaStandingsResponse> {
  await ensureAuthHydrated();
  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    try {
      const remote = await fetchJson<ArenaStandingsResponse>(
        `/api/mobile/arena/standings?period=${encodeURIComponent(period)}`
      );
      if (currentAccountId() === user.id) setCachedStandings(period, remote);
      return remote;
    } catch {
      const stale = getStandingsCacheEntry(period);
      if (stale) return stale.data;
    }
  }

  const raw = await AsyncStorage.getItem(localKey(user.id, STORAGE_KEYS.OFFLINE_ARENA));
  const local = raw
    ? (JSON.parse(raw) as { points: number; matches: number; total: number })
    : { points: 0, matches: 0, total: 0 };
  const acc =
    local.total > 0
      ? `${((100 * local.points) / local.total).toFixed(1)}%`
      : '—';
  const myName = `${user.fullName || user.username || 'Người học'} (Bạn)`;
  const fallback: ArenaStandingsResponse = {
    period,
    me: {
      rankText: local.matches > 0 ? '#1' : '—',
      points: local.points,
      matchesPlayed: local.matches,
      accuracyText: acc,
    },
    entries:
      local.matches > 0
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
  if (currentAccountId() === user.id) setCachedStandings(period, fallback);
  return fallback;
}

export async function fetchArenaStandings(
  user: UserProfile,
  period: 'week' | 'month' | 'all' = 'week',
  forceRefresh = false
): Promise<ArenaStandingsResponse> {
  const existing = getStandingsCacheEntry(period);
  if (!forceRefresh && existing) {
    if (!isCacheFresh(existing.ts)) {
      void dedupeRequest(`standings:${user.id}:${period}`, () =>
        loadStandingsRemoteOrLocal(user, period)
      );
    }
    return existing.data;
  }
  return dedupeRequest(`standings:${user.id}:${period}`, () =>
    loadStandingsRemoteOrLocal(user, period)
  );
}

export async function saveArenaMatchResult(
  user: UserProfile,
  payload: ArenaSaveResultPayload
): Promise<void> {
  await ensureAuthHydrated();
  markStatsCacheStale();

  if (!payload.isPractice && payload.totalQuestions > 0) {
    try {
      const raw = await AsyncStorage.getItem(localKey(user.id, STORAGE_KEYS.OFFLINE_ARENA));
      const local = raw
        ? (JSON.parse(raw) as {
            points: number;
            matches: number;
            total: number;
          })
        : { points: 0, matches: 0, total: 0 };
      local.points += Math.max(0, payload.correctCount);
      local.matches += 1;
      local.total += payload.totalQuestions;
      await AsyncStorage.setItem(
        localKey(user.id, STORAGE_KEYS.OFFLINE_ARENA),
        JSON.stringify(local)
      );
    } catch {
      // Ignore local cache error
    }
  }

  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    try {
      await flushPendingOfflineSync();
      if (currentAccountId() !== user.id || !getCachedToken()) return;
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
    if (!user.isOffline) await enqueuePendingArena(user.id, payload);
  }
}

export async function sendAiChatMessage(
  prompt: string,
  history: Pick<AiChatTurn, 'sender' | 'content'>[]
): Promise<AiChatResponse> {
  await ensureAuthHydrated();
  if (!getCachedToken()) {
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
  const token = getCachedToken();
  if (!token) {
    throw new Error(
      'Bạn cần đăng nhập tài khoản kết nối Server trên máy tính để chấm điểm phát âm AI.'
    );
  }

  const formData = new FormData();
  formData.append('hanzi', hanzi);
  formData.append('pinyin', pinyin);
  formData.append('level', levelName);
  formData.append('sentenceMode', sentenceMode ? 'true' : 'false');

  const url = `${getServerUrl()}/api/mobile/pronunciation/assess`;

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
          Authorization: `Bearer ${token}`,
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
