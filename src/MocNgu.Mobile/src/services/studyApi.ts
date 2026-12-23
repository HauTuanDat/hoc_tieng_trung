import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DashboardResponse,
  LessonCatalogItem,
  LessonResponse,
  UserProfile,
  VocabSearchItem,
  VocabWord,
} from '../types';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import {
  buildOptimizedHsk1Catalog,
  buildOptimizedHsk1Lesson,
  findOptimizedHsk1LessonForWord,
  getOptimizedHsk1LevelSummary,
} from '../data/hsk1OptimizedRoadmap';
import {
  STORAGE_KEYS,
  localKey,
  currentAccountId,
  ensureAuthHydrated,
  fetchJson,
  getCachedToken,
  getLocalTodayString,
  getOfflineLearnedSet,
  getOfflineStudiedDays,
  setStoredUser,
} from './storageAndClient';
import {
  enqueuePendingActivity,
  enqueuePendingProgress,
  flushPendingOfflineSync,
} from './offlineSync';
import {
  dedupeRequest,
  getCatalogCacheEntry,
  getDashboardCacheEntry,
  getLessonCacheEntry,
  isCacheFresh,
  markStatsCacheStale,
  setCachedCatalog,
  setCachedDashboard,
  setCachedLesson,
  updateCachedWordLearned,
} from './memoryCache';

let serverHsk1LearnedState: {
  userId: number;
  ts: number;
  ids: Set<number>;
  hanzis: Set<string>;
} | null = null;

async function resolveHsk1LearnedState(
  user: UserProfile
): Promise<{ ids: Set<number>; hanzis: Set<string> }> {
  const localIds = await getOfflineLearnedSet(user.id);
  const ids = new Set<number>(localIds);
  const hanzis = new Set<string>();

  await ensureAuthHydrated();
  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    if (
      serverHsk1LearnedState &&
      serverHsk1LearnedState.userId === user.id &&
      Date.now() - serverHsk1LearnedState.ts < 35_000
    ) {
      serverHsk1LearnedState.ids.forEach((id) => ids.add(id));
      serverHsk1LearnedState.hanzis.forEach((hz) => hanzis.add(hz));
      return { ids, hanzis };
    }

    try {
      const serverIds = new Set<number>();
      const serverHanzis = new Set<string>();
      const catRes = await fetchJson<{
        level: number;
        totalLessons: number;
        lessons: LessonCatalogItem[];
      }>('/api/mobile/lessons/1/catalog');

      if (currentAccountId() !== user.id) return { ids, hanzis };
      const pagesWithLearned = (catRes.lessons || []).filter(
        (l) => (l.learnedWords || 0) > 0
      );
      const sumLearned = pagesWithLearned.reduce(
        (s, l) => s + (l.learnedWords || 0),
        0
      );

      if (sumLearned > 0 && sumLearned <= 80) {
        const learnedHits = await fetchJson<{
          total: number;
          items: VocabSearchItem[];
        }>('/api/mobile/vocab/search?level=1&onlyLearned=true&limit=80');
        for (const item of learnedHits.items || []) {
          if (item.id) serverIds.add(item.id);
          if (item.hanzi) serverHanzis.add(item.hanzi.trim());
        }
      } else if (sumLearned > 80) {
        const pageLessons = await Promise.all(
          pagesWithLearned.map((p) =>
            fetchJson<LessonResponse>(`/api/mobile/lessons/1?page=${p.page}`)
          )
        );
        for (const pl of pageLessons) {
          for (const w of pl.words || []) {
            if (w.learned) {
              serverIds.add(w.id);
              serverHanzis.add(w.hanzi.trim());
            }
          }
        }
      }

      serverHsk1LearnedState = {
        userId: user.id,
        ts: Date.now(),
        ids: serverIds,
        hanzis: serverHanzis,
      };
      serverIds.forEach((id) => ids.add(id));
      serverHanzis.forEach((hz) => hanzis.add(hz));
    } catch {
      if (serverHsk1LearnedState && serverHsk1LearnedState.userId === user.id) {
        serverHsk1LearnedState.ids.forEach((id) => ids.add(id));
        serverHsk1LearnedState.hanzis.forEach((hz) => hanzis.add(hz));
      }
    }
  }

  return { ids, hanzis };
}

function consecutiveDays(days: string[]) {
  const dates = new Set(days);
  const date = new Date();
  if (!dates.has(getLocalTodayString())) date.setDate(date.getDate() - 1);
  let count = 0;
  while (dates.has([date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'))) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

async function loadDashboardRemoteOrLocal(
  user: UserProfile
): Promise<DashboardResponse> {
  await ensureAuthHydrated();
  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    // Flush queued offline events in the background without blocking dashboard paint
    void flushPendingOfflineSync();
    try {
      const [remote, hsk1State] = await Promise.all([
        fetchJson<DashboardResponse>('/api/mobile/dashboard'),
        resolveHsk1LearnedState(user),
      ]);
      const hsk1Summary = getOptimizedHsk1LevelSummary(
        hsk1State.ids,
        hsk1State.hanzis
      );
      const patchedLevels = (remote.levels || []).map((lv) =>
        lv.level === 1 ? hsk1Summary : lv
      );
      const patchedRemote: DashboardResponse = {
        ...remote,
        levels: patchedLevels,
      };
      if (currentAccountId() !== user.id) return patchedRemote;
      if (patchedRemote.user) {
        void setStoredUser(patchedRemote.user);
      }
      if (currentAccountId() === user.id) setCachedDashboard(patchedRemote);
      return patchedRemote;
    } catch {
      // Fallback to cached or local summary if server temporarily unreachable
      const stale = getDashboardCacheEntry();
      if (stale) return stale.data;
    }
  }

  const learnedSet = await getOfflineLearnedSet(user.id);
  const studiedDates = await getOfflineStudiedDays(user.id);
  const today = getLocalTodayString();
  const learnedToday = studiedDates.includes(today);

  const levels = [1, 2, 3, 4, 5, 6].map((lv) => {
    if (lv === 1) {
      return getOptimizedHsk1LevelSummary(learnedSet);
    }
    const words = OFFLINE_VOCAB_BY_LEVEL[lv] || [];
    const learnedCount = words.filter((w) => learnedSet.has(w.id)).length;
    return {
      level: lv,
      title: `HSK ${lv}`,
      totalWords: words.length,
      totalPages: Math.max(1, Math.ceil(words.length / 15)),
      learnedWords: learnedCount,
    };
  });

  const localDash: DashboardResponse = {
    user: {
      ...user,
      wordsLearnedCount: learnedSet.size,
      streakDays:
        consecutiveDays(studiedDates),
    },
    demoMode: true,
    streakDays: consecutiveDays(studiedDates),
    learnedToday,
    studiedDates,
    challengeWord: {
      hanzi: '家庭',
      pinyin: 'jiātíng',
      meaning: 'Gia đình',
    },
    levels,
  };
  if (currentAccountId() === user.id) setCachedDashboard(localDash);
  return localDash;
}

export async function fetchDashboard(
  user: UserProfile,
  forceRefresh = false
): Promise<DashboardResponse> {
  const existing = getDashboardCacheEntry();
  if (!forceRefresh && existing) {
    if (!isCacheFresh(existing.ts)) {
      void dedupeRequest('dashboard:' + user.id, () => loadDashboardRemoteOrLocal(user));
    }
    return existing.data;
  }
  return dedupeRequest('dashboard:' + user.id, () => loadDashboardRemoteOrLocal(user));
}

async function loadLessonRemoteOrCached(
  user: UserProfile,
  level: number,
  page: number
): Promise<LessonResponse> {
  if (level === 1) {
    const { ids, hanzis } = await resolveHsk1LearnedState(user);
    const hsk1Lesson = buildOptimizedHsk1Lesson(page, ids, hanzis);
    if (currentAccountId() === user.id) setCachedLesson(1, hsk1Lesson.page, hsk1Lesson);
    return hsk1Lesson;
  }

  await ensureAuthHydrated();
  const cacheKey = localKey(user.id, `lesson:${level}:${page}`);

  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    try {
      const serverLesson = await fetchJson<LessonResponse>(
        `/api/mobile/lessons/${level}?page=${page}`
      );
      if (currentAccountId() === user.id && serverLesson.words.length > 0) {
        if (currentAccountId() === user.id) setCachedLesson(level, page, serverLesson);
        AsyncStorage.setItem(cacheKey, JSON.stringify(serverLesson)).catch(
          () => {}
        );
        return serverLesson;
      }
    } catch {
      const stale = getLessonCacheEntry(level, page);
      if (stale) return stale.data;
    }
  }

  const learnedSet = await getOfflineLearnedSet(user.id);
  try {
    const cachedRaw = await AsyncStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cachedLesson = JSON.parse(cachedRaw) as LessonResponse;
      if (cachedLesson?.words?.length > 0) {
        const hydrated: LessonResponse = {
          ...cachedLesson,
          words: cachedLesson.words.map((w) => ({
            ...w,
            learned: w.learned || learnedSet.has(w.id),
          })),
        };
        if (currentAccountId() === user.id) setCachedLesson(level, page, hydrated);
        return hydrated;
      }
    }
  } catch {
    // Ignore corrupted lesson cache
  }

  const baseWords = OFFLINE_VOCAB_BY_LEVEL[level] || [];
  const allWords: VocabWord[] = baseWords.map((w, i) => ({
    ...w,
    level: `HSK ${level}`,
    orderNumber: w.orderNumber ?? i + 1,
    learned: learnedSet.has(w.id),
  }));
  const pageSize = 15;
  const lastPage = Math.max(1, Math.ceil(allWords.length / pageSize));
  const clampedPage = Math.max(1, Math.min(page, lastPage));
  const sliceStart = (clampedPage - 1) * pageSize;
  const pageWords = allWords.slice(sliceStart, sliceStart + pageSize);

  const fallbackLesson: LessonResponse = {
    level,
    page: clampedPage,
    lastPage,
    total: allWords.length,
    learnedInLevel: allWords.filter((w) => w.learned).length,
    lessonTitle: `Bài ${clampedPage}: Từ vựng HSK ${level}`,
    words: pageWords,
  };
  if (currentAccountId() === user.id) setCachedLesson(level, page, fallbackLesson);
  return fallbackLesson;
}

export async function fetchLesson(
  user: UserProfile,
  level: number,
  page = 1,
  forceRefresh = false
): Promise<LessonResponse> {
  const existing = getLessonCacheEntry(level, page);
  if (!forceRefresh && existing) {
    if (!isCacheFresh(existing.ts)) {
      void dedupeRequest(`lesson:${user.id}:${level}_${page}`, () =>
        loadLessonRemoteOrCached(user, level, page)
      );
    }
    return existing.data;
  }
  return dedupeRequest(`lesson:${user.id}:${level}_${page}`, () =>
    loadLessonRemoteOrCached(user, level, page)
  );
}

async function loadCatalogRemoteOrFallback(
  user: UserProfile,
  level: number,
  fallbackLastPage: number
): Promise<LessonCatalogItem[]> {
  if (level === 1) {
    const { ids, hanzis } = await resolveHsk1LearnedState(user);
    const hsk1Catalog = buildOptimizedHsk1Catalog(ids, hanzis);
    if (currentAccountId() === user.id) setCachedCatalog(1, hsk1Catalog);
    return hsk1Catalog;
  }

  await ensureAuthHydrated();
  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
    try {
      const res = await fetchJson<{
        level: number;
        totalLessons: number;
        lessons: LessonCatalogItem[];
      }>(`/api/mobile/lessons/${level}/catalog`);
      if (res.lessons && res.lessons.length > 0) {
        if (currentAccountId() === user.id) setCachedCatalog(level, res.lessons);
        return res.lessons;
      }
    } catch {
      const stale = getCatalogCacheEntry(level);
      if (stale) return stale.data;
    }
  }
  const offlineBase = OFFLINE_VOCAB_BY_LEVEL[level] || [];
  const offlinePages =
    offlineBase.length > 0
      ? Math.max(1, Math.ceil(offlineBase.length / 15))
      : Math.max(1, fallbackLastPage);
  const learnedSet = await getOfflineLearnedSet(user.id);
  const fallback = Array.from({ length: offlinePages }, (_, idx) => {
    const slice = offlineBase.slice(idx * 15, (idx + 1) * 15);
    const preview = slice
      .slice(0, 3)
      .map((w) => w.hanzi)
      .join(' · ');
    return {
      page: idx + 1,
      title: preview
        ? `Bài ${idx + 1}: ${preview}`
        : `Bài ${idx + 1}`,
      totalWords: slice.length || 15,
      learnedWords: slice.filter((w) => learnedSet.has(w.id)).length,
    };
  });
  if (currentAccountId() === user.id) setCachedCatalog(level, fallback);
  return fallback;
}

export async function fetchLessonCatalog(
  user: UserProfile,
  level: number,
  fallbackLastPage = 1,
  forceRefresh = false
): Promise<LessonCatalogItem[]> {
  const existing = getCatalogCacheEntry(level);
  if (!forceRefresh && existing) {
    if (!isCacheFresh(existing.ts)) {
      void dedupeRequest(`catalog:${user.id}:${level}`, () =>
        loadCatalogRemoteOrFallback(user, level, fallbackLastPage)
      );
    }
    return existing.data;
  }
  return dedupeRequest(`catalog:${user.id}:${level}`, () =>
    loadCatalogRemoteOrFallback(user, level, fallbackLastPage)
  );
}

let progressWrite = Promise.resolve();

export async function toggleWordLearned(
  user: UserProfile,
  wordId: number,
  level: number,
  learned: boolean,
  hanzi?: string
): Promise<void> {
  if (currentAccountId() !== user.id) return;
  updateCachedWordLearned(level, wordId, hanzi, learned);
  if (level === 1 && serverHsk1LearnedState?.userId === user.id) {
    if (learned) {
      serverHsk1LearnedState.ids.add(wordId);
      if (hanzi) serverHsk1LearnedState.hanzis.add(hanzi.trim());
    } else {
      serverHsk1LearnedState.ids.delete(wordId);
      if (hanzi) serverHsk1LearnedState.hanzis.delete(hanzi.trim());
    }
  }

  // Chapter completion may report multiple words in the same tick.
  const write = progressWrite.then(async () => {
    if (currentAccountId() !== user.id) return;
    const learnedSet = await getOfflineLearnedSet(user.id);
    if (learned) learnedSet.add(wordId);
    else learnedSet.delete(wordId);
    await AsyncStorage.setItem(localKey(user.id, STORAGE_KEYS.OFFLINE_PROGRESS),
      JSON.stringify(Array.from(learnedSet)));

    if (learned) {
      const today = getLocalTodayString();
      const days = await getOfflineStudiedDays(user.id);
      if (!days.includes(today)) {
        await AsyncStorage.setItem(localKey(user.id, STORAGE_KEYS.OFFLINE_DAYS),
          JSON.stringify([...days, today]));
      }
    }
    if (!user.isOffline && currentAccountId() === user.id) {
      await enqueuePendingProgress(user.id, { wordId, level, learned, hanzi });
    }
  });
  progressWrite = write.catch(() => {});
  await write;
  if (!user.isOffline && currentAccountId() === user.id) void flushPendingOfflineSync();
}

export async function recordSkillActivity(
  user: UserProfile,
  skill: 'Quiz' | 'Sentence' | 'Handwriting' | 'Listening' | 'Reading',
  correct?: number,
  total?: number,
  itemKey?: string
): Promise<void> {
  markStatsCacheStale();
  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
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
  if (!user.isOffline) await enqueuePendingActivity(user.id, { skill, correct, total, itemKey });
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

  if (!user.isOffline && currentAccountId() === user.id && getCachedToken()) {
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
      return (res.items || []).map((item) => {
        if (item.levelNum === 1) {
          const mapped = findOptimizedHsk1LessonForWord(item.hanzi);
          if (mapped) {
            return {
              ...item,
              lessonPage: mapped.page,
              lessonTitle: mapped.fullTitle,
            };
          }
        }
        return item;
      });
    } catch {
      // Fall back to local offline search below
    }
  }

  const learnedSet = await getOfflineLearnedSet(user.id);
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

      const hsk1Mapped =
        lv === 1 ? findOptimizedHsk1LessonForWord(w.hanzi) : null;
      results.push({
        ...w,
        learned: isLearned,
        level: `HSK ${lv}`,
        levelNum: lv,
        lessonPage: hsk1Mapped?.page ?? Math.floor(words.indexOf(w) / 15) + 1,
        lessonTitle: hsk1Mapped?.fullTitle ?? `HSK ${lv} · Từ vựng cơ bản`,
      });
      if (results.length >= limit) return results;
    }
  }
  return results;
}
