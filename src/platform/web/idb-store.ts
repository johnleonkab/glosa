import { createStore, del, get, keys, set } from 'idb-keyval';
import { createMemoryStore, type KeyValueStore } from '../../core/storage/types.ts';

/** IndexedDB-backed store. Falls back to memory when IndexedDB is blocked (private mode etc). */
export function createIdbStore(dbName = 'glosa', storeName = 'kv'): KeyValueStore {
  if (typeof indexedDB === 'undefined') return createMemoryStore();
  const db = createStore(dbName, storeName);
  return {
    get: <T>(key: string) => get<T>(key, db),
    set: (key, value) => set(key, value, db),
    delete: (key) => del(key, db),
    async keys(prefix = '') {
      const all = await keys<string>(db);
      return all.filter((k) => typeof k === 'string' && k.startsWith(prefix));
    },
  };
}
