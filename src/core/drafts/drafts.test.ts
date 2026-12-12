import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/types.ts';
import { createDraftStore } from './drafts.ts';

describe('draft store', () => {
  it('moves drafts with a renamed folder, leaving look-alike paths alone', async () => {
    const drafts = createDraftStore(createMemoryStore());
    const ref = { owner: 'o', repo: 'r' };
    const draft = { text: 'x', baseSha: 's', updatedAt: 1 };
    await drafts.put({ ...ref, branch: 'main', path: 'docs/a.md' }, draft);
    await drafts.put({ ...ref, branch: 'main', path: 'docs-old/b.md' }, draft);
    await drafts.move(ref, 'main', 'docs', 'notes');
    expect((await drafts.listForBranch(ref, 'main')).sort()).toEqual([
      'docs-old/b.md',
      'notes/a.md',
    ]);
  });
});
