import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/types.ts';
import { createPendingStore } from './pending.ts';

describe('pending comments', () => {
  const ref = { owner: 'o', repo: 'r' };
  const loc = { ...ref, branch: 'main', path: 'docs/a.md' };
  const comment = (id: string, createdAt: number) => ({ id, text: id, quote: null, createdAt });

  it('lists a document’s comments in order and clears them', async () => {
    const store = createPendingStore(createMemoryStore());
    await store.add(loc, comment('b', 2));
    await store.add(loc, comment('a', 1));
    await store.add({ ...loc, path: 'docs/a.md.bak' }, comment('x', 3));
    expect((await store.list(loc)).map((c) => c.id)).toEqual(['a', 'b']);
    await store.clear(loc);
    expect(await store.list(loc)).toEqual([]);
    expect(await store.list({ ...loc, path: 'docs/a.md.bak' })).toHaveLength(1);
  });

  it('follows renamed folders', async () => {
    const store = createPendingStore(createMemoryStore());
    await store.add(loc, comment('a', 1));
    await store.move(ref, 'main', 'docs', 'notes');
    expect(await store.list({ ...loc, path: 'notes/a.md' })).toHaveLength(1);
    expect(await store.list(loc)).toHaveLength(0);
  });
});
