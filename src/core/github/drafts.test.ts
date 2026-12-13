import { describe, expect, it } from 'vitest';
import { draftOwner, linkedDraft, newDraftName, planCombine, type FileEntry } from './drafts.ts';

const f = (sha: string): FileEntry => ({ sha, mode: '100644' });
const files = (entries: Record<string, string>) =>
  new Map(Object.entries(entries).map(([path, sha]) => [path, f(sha)]));

describe('draftOwner', () => {
  it('recognises Claude and Glosa drafts', () => {
    expect(draftOwner('claude/issue-12-20250101-1200')).toEqual({ kind: 'claude', issue: 12 });
    expect(draftOwner('claude/fix-typo')).toEqual({ kind: 'claude', issue: null });
    expect(draftOwner('glosa/ana/nuevo-capitulo')).toEqual({
      kind: 'person',
      login: 'ana',
      title: 'nuevo capitulo',
    });
    expect(draftOwner('feature/x')).toEqual({ kind: 'unknown' });
  });
});

describe('newDraftName', () => {
  it('makes a readable, unique name', () => {
    expect(newDraftName('ana', 'Capítulo 3: revisión', [])).toBe('glosa/ana/capitulo-3-revision');
    expect(newDraftName('ana', 'Plan', ['glosa/ana/plan', 'glosa/ana/plan-2'])).toBe(
      'glosa/ana/plan-3',
    );
    expect(newDraftName('ana', '¿?', [])).toBe('glosa/ana/draft');
  });
});

describe('planCombine', () => {
  it('takes what only the other side changed and flags what both changed', () => {
    const base = files({ 'a.md': '1', 'b.md': '1', 'c.md': '1', 'd.md': '1', 'e.md': '1' });
    const mine = files({ 'a.md': '1', 'b.md': '2', 'c.md': '2', 'd.md': '2', 'e.md': '1' });
    const theirs = files({ 'a.md': '9', 'b.md': '1', 'c.md': '3', 'd.md': '2', 'new.md': '5' });
    expect(planCombine(base, mine, theirs)).toEqual([
      { kind: 'take', path: 'a.md', entry: f('9') },
      { kind: 'both', path: 'c.md', base: f('1'), mine: f('2'), theirs: f('3') },
      { kind: 'take', path: 'e.md', entry: null },
      { kind: 'take', path: 'new.md', entry: f('5') },
    ]);
  });

  it('flags a file removed on one side and changed on the other', () => {
    const plan = planCombine(files({ 'a.md': '1' }), files({ 'a.md': '2' }), files({}));
    expect(plan).toEqual([
      { kind: 'both', path: 'a.md', base: f('1'), mine: f('2'), theirs: null },
    ]);
  });
});

describe('linkedDraft', () => {
  const ref = { owner: 'ana', repo: 'notes' };
  it('finds the draft in Claude replies', () => {
    expect(
      linkedDraft(
        'Done.\n\n[View branch](https://github.com/ana/notes/tree/claude/issue-3-20250101-1200)',
        ref,
      ),
    ).toBe('claude/issue-3-20250101-1200');
    expect(
      linkedDraft(
        '[Create PR ➔](https://github.com/ana/notes/compare/main...claude/issue-3-x?quick_pull=1)',
        ref,
      ),
    ).toBe('claude/issue-3-x');
  });
  it('ignores other repositories and plain text', () => {
    expect(linkedDraft('https://github.com/bob/notes/tree/x', ref)).toBeNull();
    expect(linkedDraft('no links', ref)).toBeNull();
  });
});
