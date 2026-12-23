import {
  ArenaStandingsResponse,
  DashboardResponse,
  LessonCatalogItem,
  LessonResponse,
} from '../types';

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const DEFAULT_TTL_MS = 60_000;

let dashboardEntry: CacheEntry<DashboardResponse> | null = null;
const lessonEntries = new Map<string, CacheEntry<LessonResponse>>();
const catalogEntries = new Map<number, CacheEntry<LessonCatalogItem[]>>();
const standingsEntries = new Map<string, CacheEntry<ArenaStandingsResponse>>();
const inFlightRequests = new Map<string, Promise<any>>();

function lessonKey(level: number, page: number): string {
  return `${level}_${page}`;
}

export function isCacheFresh(ts: number, ttlMs = DEFAULT_TTL_MS): boolean {
  return Date.now() - ts < ttlMs;
}

export function dedupeRequest<T>(
  key: string,
  factory: () => Promise<T>
): Promise<T> {
  const existing = inFlightRequests.get(key);
  if (existing) return existing as Promise<T>;

  const promise = factory().finally(() => {
    if (inFlightRequests.get(key) === promise) inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

export function peekCachedDashboard(): DashboardResponse | null {
  return dashboardEntry?.data ?? null;
}

export function getDashboardCacheEntry(): CacheEntry<DashboardResponse> | null {
  return dashboardEntry;
}

export function setCachedDashboard(data: DashboardResponse): void {
  dashboardEntry = { data, ts: Date.now() };
}

export function peekCachedLesson(
  level: number,
  page = 1
): LessonResponse | null {
  return lessonEntries.get(lessonKey(level, page))?.data ?? null;
}

export function getLessonCacheEntry(
  level: number,
  page = 1
): CacheEntry<LessonResponse> | null {
  return lessonEntries.get(lessonKey(level, page)) ?? null;
}

export function setCachedLesson(
  level: number,
  page: number,
  data: LessonResponse
): void {
  lessonEntries.set(lessonKey(level, page), { data, ts: Date.now() });
  if (data.page && data.page !== page) {
    lessonEntries.set(lessonKey(level, data.page), { data, ts: Date.now() });
  }
}

export function peekCachedCatalog(level: number): LessonCatalogItem[] | null {
  return catalogEntries.get(level)?.data ?? null;
}

export function getCatalogCacheEntry(
  level: number
): CacheEntry<LessonCatalogItem[]> | null {
  return catalogEntries.get(level) ?? null;
}

export function setCachedCatalog(
  level: number,
  data: LessonCatalogItem[]
): void {
  catalogEntries.set(level, { data, ts: Date.now() });
}

export function peekCachedStandings(
  period = 'week'
): ArenaStandingsResponse | null {
  return standingsEntries.get(period)?.data ?? null;
}

export function getStandingsCacheEntry(
  period = 'week'
): CacheEntry<ArenaStandingsResponse> | null {
  return standingsEntries.get(period) ?? null;
}

export function setCachedStandings(
  period: string,
  data: ArenaStandingsResponse
): void {
  standingsEntries.set(period, { data, ts: Date.now() });
}

export function updateCachedWordLearned(
  level: number,
  wordId: number,
  hanzi: string | undefined,
  learned: boolean
): void {
  let delta = 0;
  const changedPages = new Set<number>();

  for (const [key, entry] of lessonEntries.entries()) {
    if (!key.startsWith(`${level}_`)) continue;
    let changed = false;
    const updatedWords = entry.data.words.map((w) => {
      const match = w.id === wordId || (Boolean(hanzi) && w.hanzi === hanzi);
      if (!match || w.learned === learned) return w;
      changed = true;
      delta = learned ? 1 : -1;
      return { ...w, learned };
    });
    if (changed) {
      changedPages.add(entry.data.page);
      lessonEntries.set(key, {
        ts: Date.now(),
        data: {
          ...entry.data,
          learnedInLevel: Math.max(0, (entry.data.learnedInLevel ?? 0) + delta),
          words: updatedWords,
        },
      });
    }
  }

  if (delta !== 0 && dashboardEntry) {
    const nextLevels = dashboardEntry.data.levels.map((lv) =>
      lv.level === level
        ? {
            ...lv,
            learnedWords: Math.max(0, lv.learnedWords + delta),
          }
        : lv
    );
    dashboardEntry = {
      ts: 0, // mark stale for silent background revalidation
      data: {
        ...dashboardEntry.data,
        levels: nextLevels,
        user: {
          ...dashboardEntry.data.user,
          wordsLearnedCount: Math.max(
            0,
            (dashboardEntry.data.user.wordsLearnedCount ?? 0) + delta
          ),
        },
      },
    };
  }

  const cat = catalogEntries.get(level);
  if (cat && delta !== 0) {
    const updatedCat =
      changedPages.size > 0
        ? cat.data.map((c) =>
            changedPages.has(c.page)
              ? {
                  ...c,
                  learnedWords: Math.max(
                    0,
                    Math.min(c.totalWords, (c.learnedWords || 0) + delta)
                  ),
                }
              : c
          )
        : cat.data;
    catalogEntries.set(level, { data: updatedCat, ts: 0 });
  }
}

export function markStatsCacheStale(): void {
  if (dashboardEntry) {
    dashboardEntry = { ...dashboardEntry, ts: 0 };
  }
  for (const [k, v] of standingsEntries.entries()) {
    standingsEntries.set(k, { ...v, ts: 0 });
  }
}

export function clearAllMemoryCache(): void {
  dashboardEntry = null;
  lessonEntries.clear();
  catalogEntries.clear();
  standingsEntries.clear();
  inFlightRequests.clear();
}
