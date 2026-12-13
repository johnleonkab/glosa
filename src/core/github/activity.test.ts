import { describe, expect, it } from 'vitest';
import { diffHeads } from './activity.ts';

const draft = (name: string, head: string) => ({ name, head, protected: false });

describe('diffHeads', () => {
  it('finds drafts with new versions, new drafts and deleted ones', () => {
    const seen = new Map([
      ['main', 'a1'],
      ['glosa/ana/plan', 'b1'],
      ['old', 'c1'],
    ]);
    expect(
      diffHeads(seen, [
        draft('main', 'a1'),
        draft('glosa/ana/plan', 'b2'),
        draft('claude/issue-3', 'd1'),
      ]),
    ).toEqual({
      changed: [{ name: 'glosa/ana/plan', from: 'b1', to: 'b2' }],
      created: [{ name: 'claude/issue-3', to: 'd1' }],
      deleted: ['old'],
    });
  });

  it('reports nothing when nothing moved', () => {
    expect(diffHeads(new Map([['main', 'a1']]), [draft('main', 'a1')])).toEqual({
      changed: [],
      created: [],
      deleted: [],
    });
  });
});
