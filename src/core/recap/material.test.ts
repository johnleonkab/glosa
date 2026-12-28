import { describe, expect, it } from 'vitest';
import type { RecapChanges, RecapDiff } from '../github/recap.ts';
import { pickDiffs, recapMaterial } from './material.ts';
import { MAX_MATERIAL_CHARS } from './types.ts';

const diff = (path: string, additions: number, patch: string | null = '+x'): RecapDiff => ({
  path,
  change: 'modified',
  additions,
  deletions: 0,
  patch,
  draft: null,
});
const RANGE = { from: Date.UTC(2026, 0, 1), to: Date.UTC(2026, 0, 3) };
const EMPTY: RecapChanges = {
  versions: [],
  moreVersions: 0,
  proposals: [],
  diffs: [],
  moreDrafts: 0,
};

describe('pickDiffs', () => {
  it('puts documents first, then the largest, and leaves out noise and images', () => {
    const { shown, rest } = pickDiffs([
      diff('src/small.ts', 1),
      diff('package-lock.json', 900),
      diff('src/large.ts', 50),
      diff('docs/plan.md', 2),
      diff('logo.png', 0, null),
    ]);
    expect(shown.map((d) => d.path)).toEqual(['docs/plan.md', 'src/large.ts', 'src/small.ts']);
    expect(rest.map((d) => d.path)).toEqual(['package-lock.json', 'logo.png']);
  });

  it('stays within the size allowed', () => {
    const { shown, rest } = pickDiffs([diff('a.md', 9, 'x'.repeat(80)), diff('b.md', 1)], 50);
    expect(shown.map((d) => d.path)).toEqual(['b.md']);
    expect(rest.map((d) => d.path)).toEqual(['a.md']);
  });
});

describe('recapMaterial', () => {
  it('gives every version and proposal its id, with drafts named as people read them', () => {
    const text = recapMaterial(
      {
        ...EMPTY,
        versions: [
          {
            id: 'V1',
            draft: 'glosa/ana/plan',
            sha: 'a',
            title: 'Update prices',
            body: '',
            authorName: 'Ana',
            authorLogin: 'ana',
            avatarUrl: null,
            date: '2026-01-02T10:00:00Z',
            url: '',
          },
        ],
        proposals: [
          {
            id: 'P7',
            number: 7,
            title: 'New plan',
            body: 'Why',
            state: 'published',
            author: 'ana',
            createdAt: '2026-01-02T11:00:00Z',
            draft: 'glosa/ana/plan',
            url: '',
          },
        ],
        diffs: [diff('plan.md', 1, '+10 €')],
      },
      RANGE,
      () => 'Plan',
    );
    expect(text).toContain('PERIOD: 2026-01-01T00:00:00.000Z to 2026-01-03T00:00:00.000Z');
    expect(text).toContain('[V1] 2026-01-02T10:00:00Z by ana, in the draft "Plan": Update prices');
    expect(text).toContain('[P7] #7 by ana, published');
    expect(text).toContain('### plan.md (modified) in the published version\n+10 €');
  });

  it('never exceeds what the server accepts', () => {
    const versions = Array.from({ length: 150 }, (_, i) => ({
      id: `V${String(i)}`,
      draft: null,
      sha: String(i),
      title: 't'.repeat(500),
      body: 'b'.repeat(5000),
      authorName: '',
      authorLogin: null,
      avatarUrl: null,
      date: '',
      url: '',
    }));
    const text = recapMaterial({ ...EMPTY, versions }, RANGE, (d) => d);
    expect(text.length).toBeLessThanOrEqual(MAX_MATERIAL_CHARS);
  });
});
