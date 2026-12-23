import { UserProfile } from '../types';
import {
  fetchDashboard,
  fetchLesson,
  fetchLessonCatalog,
} from './studyApi';
import { fetchArenaStandings } from './aiAndArenaApi';
import { prefetchLessonVisuals } from '../features/vocab/vocabImageService';

export * from './storageAndClient';
export * from './memoryCache';
export * from './offlineSync';
export * from './authApi';
export * from './studyApi';
export * from './aiAndArenaApi';

/**
 * Warms in-memory SWR caches in the background so switching between
 * Dashboard, Vocab, Practice, Speaking, Arena, and Profile is instant (0 ms).
 */
export function prefetchTabBundle(
  user: UserProfile,
  level: number,
  page = 1
): void {
  void fetchDashboard(user).catch(() => {});
  void fetchLesson(user, level, page)
    .then((lesson) => prefetchLessonVisuals(lesson.words, level))
    .catch(() => {});
  if (page !== 1) {
    void fetchLesson(user, level, 1).catch(() => {});
  }
  void fetchLessonCatalog(user, level, 28).catch(() => {});
  void fetchArenaStandings(user, 'week').catch(() => {});
}
