import { ArenaSaveResultPayload } from '../types';
import {
  STORAGE_KEYS,
  ensureAuthHydrated,
  fetchJson,
  currentAccountId,
  localKey,
  getCachedToken,
  readQueue,
  writeQueue,
} from './storageAndClient';

export interface PendingProgressItem {
  wordId: number;
  level: number;
  learned: boolean;
  hanzi?: string;
}

export interface PendingActivityItem {
  skill: string;
  correct?: number;
  total?: number;
  itemKey?: string;
}

// A queued event belongs to one authenticated user, even across a sign-out.
// Never replay legacy, unowned queues under the next person who signs in.
const syncing = new Map<number, Promise<void>>();
const requested = new Set<number>();
let pendingWrite = Promise.resolve();

function serialized(task: () => Promise<void>) {
  const next = pendingWrite.then(task);
  pendingWrite = next.catch(() => {});
  return next;
}

function append<T>(id: number, name: string, value: T, same?: (old: T) => boolean) {
  return serialized(async () => {
    const key = localKey(id, name);
    const items = await readQueue<T>(key);
    await writeQueue(key, [...items.filter(item => !same?.(item)), value]);
  });
}

export const enqueuePendingProgress = (id: number, item: PendingProgressItem) =>
  append(id, STORAGE_KEYS.PENDING_PROGRESS_SYNC, item, old =>
    old.level === item.level && old.wordId === item.wordId);

export const enqueuePendingArena = (id: number, item: ArenaSaveResultPayload) =>
  append(id, STORAGE_KEYS.PENDING_ARENA_SYNC, item, old => old.matchId === item.matchId);

export const enqueuePendingActivity = (id: number, item: PendingActivityItem) =>
  append(id, STORAGE_KEYS.PENDING_ACTIVITY_SYNC, item);

async function syncQueues(id: number, token: string) {
  for (const [name, route] of [
    [STORAGE_KEYS.PENDING_PROGRESS_SYNC, 'progress'],
    [STORAGE_KEYS.PENDING_ACTIVITY_SYNC, 'activity'],
    [STORAGE_KEYS.PENDING_ARENA_SYNC, 'arena/result'],
  ]) {
    const key = localKey(id, name);
    await pendingWrite;
    const items = await readQueue<unknown>(key);
    for (const item of items) {
      if (currentAccountId() !== id || getCachedToken() !== token) return;
      try {
        await fetchJson('/api/mobile/' + route, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
      } catch {
        break;
      }
      await serialized(async () => {
        const latest = await readQueue<unknown>(key);
        const index = latest.findIndex(x => JSON.stringify(x) === JSON.stringify(item));
        if (index >= 0) {
          latest.splice(index, 1);
          await writeQueue(key, latest);
        }
      });
    }
  }
}

export async function flushPendingOfflineSync(): Promise<void> {
  await ensureAuthHydrated();
  const id = currentAccountId();
  const token = getCachedToken();
  if (!id || !token) return;
  const active = syncing.get(id);
  if (active) {
    requested.add(id);
    return active;
  }
  const job = (async () => {
    try {
      do {
        requested.delete(id);
        if (currentAccountId() !== id || !getCachedToken()) break;
        await syncQueues(id, getCachedToken()!);
      } while (requested.has(id));
    } finally {
      requested.delete(id);
      syncing.delete(id);
    }
  })();
  syncing.set(id, job);
  return job;
}
