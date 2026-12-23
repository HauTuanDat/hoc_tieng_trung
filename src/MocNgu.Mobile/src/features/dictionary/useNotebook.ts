import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { dictionaryIdentity as idOf, resolveDictionaryItem, type DictionaryItem } from './dictionaryEngine';
import { localKey } from '../../services/storageAndClient';

const books = new Map<number, DictionaryItem[]>();
const listeners = new Set<() => void>();
const empty: DictionaryItem[] = [];
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};
let writes = Promise.resolve();


async function load(id: number) {
  if (!books.has(id)) {
    const raw = await AsyncStorage.getItem(localKey(id, 'notebook'));
    const parsed: DictionaryItem[] = raw ? JSON.parse(raw) : [];
    if (!books.has(id)) {
      books.set(id, Array.isArray(parsed) ? parsed.filter(w => w &&
        typeof w.hanzi === 'string' && typeof w.meaning === 'string')
        .map(resolveDictionaryItem) : []);
      listeners.forEach(fn => fn());
    }
  }
  return books.get(id) ?? empty;
}

export function useNotebook(id: number) {
  const items = useSyncExternalStore(subscribe, () => books.get(id) ?? empty, () => empty);
  useEffect(() => { void load(id).catch(() => {}); }, [id]);
  const has = (word: Pick<DictionaryItem, 'id' | 'hanzi'>) =>
    items.some(item => idOf(item) === idOf(word));
  const toggle = (word: DictionaryItem) => {
    const job = writes.then(async () => {
      const prev = await load(id);
      const next = prev.filter(item => idOf(item) !== idOf(word));
      const added = next.length === prev.length;
      if (added) next.unshift(word);
      await AsyncStorage.setItem(localKey(id, 'notebook'), JSON.stringify(next));
      books.set(id, next);
      listeners.forEach(fn => fn());
      return added;
    });
    writes = job.then(() => {}, () => {});
    return job;
  };
  return { items, has, toggle };
}
