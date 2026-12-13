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
      base.replace('Middle.', 'Mine.\n\nTheirs.'),
    );
    expect(resolveDocument(outcome.blocks, [{ text: 'Written now.' }])).toBe(
      base.replace('Middle.', 'Written now.'),
    );
  });

  it('treats a wrapped paragraph as one part', () => {
    const wrapped = '# Plan\n\nFirst line\nsecond line.\n';
    const mine = wrapped.replace('First line', 'First LINE');
    const theirs = wrapped.replace('second line.', 'second LINE.');
    const outcome = mergeDocument(wrapped, mine, theirs);
    expect(outcome.kind).toBe('choices');
    if (outcome.kind !== 'choices') return;
    expect(outcome.blocks.filter((b) => b.kind === 'choice')).toEqual([
      {
        kind: 'choice',
        mine: 'First LINE\nsecond line.',
        theirs: 'First line\nsecond LINE.',
        base: 'First line\nsecond line.',
      },
    ]);
  });

  it('combines changes to different list items', () => {
    const list = '- one\n- two\n- three\n';
    const outcome = mergeDocument(list, list.replace('one', 'uno'), list.replace('three', 'tres'));
    expect(outcome).toEqual({ kind: 'combined', text: '- uno\n- two\n- tres\n' });
  });

  it('keeps list items tight when keeping both', () => {
    const list = '- one\n- two\n';
    const outcome = mergeDocument(list, list.replace('two', 'dos'), list.replace('two', 'deux'));
    if (outcome.kind !== 'choices') throw new Error('expected choices');
    expect(resolveDocument(outcome.blocks, ['both'])).toBe('- one\n- dos\n- deux\n');
  });

  it('keeps a deletion or the other change, as chosen', () => {
    const mine = base.replace('Middle.\n\n', '');
    const theirs = base.replace('Middle.', 'Centre.');
    const outcome = mergeDocument(base, mine, theirs);
    expect(outcome.kind).toBe('choices');
    if (outcome.kind !== 'choices') return;
    expect(resolveDocument(outcome.blocks, ['theirs'])).toBe(theirs);
    expect(resolveDocument(outcome.blocks, ['mine'])).toBe(mine);
  });
});
