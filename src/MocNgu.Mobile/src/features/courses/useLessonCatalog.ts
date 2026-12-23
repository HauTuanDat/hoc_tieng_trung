import { useEffect, useState } from 'react';
import type { LessonCatalogItem, UserProfile } from '../../types';
import { fetchLessonCatalog, peekCachedCatalog } from '../../services/api';

interface Result {
  key: string;
  catalog: LessonCatalogItem[];
  error: string | null;
}

// A picker can change levels faster than the network responds. Only display a
// snapshot matching this user, level and retry, even during the first render.
export function useLessonCatalog(user: UserProfile, level: number, active: boolean, lastPage: number, retry = 0) {
  const key = [user.id, level, lastPage, retry].join(':');
  const [result, setResult] = useState<Result | null>(null);
  const current = active && result?.key === key ? result : null;
  const cached = active ? peekCachedCatalog(level) : null;
  useEffect(() => {
    if (!active) return;
    let alive = true;
    fetchLessonCatalog(user, level, lastPage, retry > 0)
      .then(catalog => {
        if (alive) setResult({ key, catalog, error: null });
      })
      .catch(() => {
        if (!alive) return;
        const previous = peekCachedCatalog(level) || [];
        setResult({ key, catalog: previous, error: previous.length ? null : 'Chưa tải được danh sách bài học. Hãy thử lại.' });
      });
    return () => { alive = false; };
  }, [active, key, lastPage, level, retry, user]);
  return {
    catalog: current?.catalog ?? cached ?? [],
    error: current?.error ?? null,
    loading: active && !current && !cached?.length,
  };
}
