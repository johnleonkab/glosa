import { diff3Merge } from 'node-diff3';

/**
 * Three-way merge of a document, line by line: the version both sides started from (base),
 * the person's unsaved text (mine) and a version someone else saved meanwhile (theirs).
 * Changes to different lines combine on their own; changes to the same lines need a choice.
 */

export type MergeBlock =
  { kind: 'same'; text: string } | { kind: 'choice'; mine: string; theirs: string; base: string };

export type MergeOutcome =
  { kind: 'combined'; text: string } | { kind: 'choices'; blocks: MergeBlock[] };

export type Choice = 'mine' | 'theirs' | 'both';

const lines = (text: string) => text.split('\n');

export function mergeDocument(base: string, mine: string, theirs: string): MergeOutcome {
  const blocks: MergeBlock[] = [];
  let same: string[] = [];
  const flush = () => {
    if (same.length > 0) blocks.push({ kind: 'same', text: same.join('\n') });
    same = [];
  };

  for (const region of diff3Merge(lines(mine), lines(base), lines(theirs))) {
    if (region.ok) {
      same.push(...region.ok);
    } else {
      flush();
      const { a, b, o } = region.conflict;
      blocks.push({ kind: 'choice', mine: a.join('\n'), theirs: b.join('\n'), base: o.join('\n') });
    }
  }
  flush();

  if (blocks.every((b) => b.kind === 'same')) {
    return { kind: 'combined', text: blocks.map((b) => b.text).join('\n') };
  }
  return { kind: 'choices', blocks };
}

/** The document after choosing, for each block that needs it, which side to keep. */
export function resolveDocument(blocks: MergeBlock[], choices: Choice[]): string {
  let i = 0;
  const parts = blocks.flatMap((block) => {
    if (block.kind === 'same') return [block.text];
    const choice = choices[i++] ?? 'mine';
    if (choice === 'mine') return block.mine === '' ? [] : [block.mine];
    if (choice === 'theirs') return block.theirs === '' ? [] : [block.theirs];
    return [block.mine, block.theirs].filter((t) => t !== '');
  });
  return parts.join('\n');
}
