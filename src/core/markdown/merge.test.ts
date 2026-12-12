import { describe, expect, it } from 'vitest';
import { mergeDocument, resolveDocument } from './merge.ts';

const base = '# Plan\n\nIntro.\n\nMiddle.\n\nEnd.\n';

describe('mergeDocument', () => {
  it('combines changes to different paragraphs', () => {
    const mine = base.replace('Intro.', 'Intro, revised.');
    const theirs = base.replace('End.', 'The end.');
    expect(mergeDocument(base, mine, theirs)).toEqual({
      kind: 'combined',
      text: '# Plan\n\nIntro, revised.\n\nMiddle.\n\nThe end.\n',
    });
  });

  it('takes identical changes once', () => {
    const both = base.replace('Middle.', 'Centre.');
    expect(mergeDocument(base, both, both)).toEqual({ kind: 'combined', text: both });
  });

  it('asks when both changed the same paragraph', () => {
    const mine = base.replace('Middle.', 'Mine.');
    const theirs = base.replace('Middle.', 'Theirs.');
    const outcome = mergeDocument(base, mine, theirs);
    expect(outcome.kind).toBe('choices');
    if (outcome.kind !== 'choices') return;
    expect(outcome.blocks.filter((b) => b.kind === 'choice')).toEqual([
      { kind: 'choice', mine: 'Mine.', theirs: 'Theirs.', base: 'Middle.' },
    ]);
    expect(resolveDocument(outcome.blocks, ['mine'])).toBe(mine);
    expect(resolveDocument(outcome.blocks, ['theirs'])).toBe(theirs);
    expect(resolveDocument(outcome.blocks, ['both'])).toBe(
      base.replace('Middle.', 'Mine.\nTheirs.'),
    );
  });

  it('keeps a deletion when chosen', () => {
    const mine = base.replace('Middle.\n\n', '');
    const theirs = base.replace('Middle.', 'Centre.');
    const outcome = mergeDocument(base, mine, theirs);
    expect(outcome.kind).toBe('choices');
    if (outcome.kind !== 'choices') return;
    expect(resolveDocument(outcome.blocks, ['theirs'])).toBe(theirs);
  });
});
