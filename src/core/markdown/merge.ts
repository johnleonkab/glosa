import { diff3Merge } from 'node-diff3';
import { isTightUnit, splitUnits } from './units.ts';

/**
 * Three-way merge of a document, paragraph by paragraph: the version both sides started from
 * (base), the person's text (mine) and another version (theirs). Changes to different parts
 * combine on their own; changes to the same part need a choice. Parts are paragraphs, headings,
 * list items, table rows and code blocks (see units.ts), so the result never splits a paragraph.
 */

export type MergeBlock =
  { kind: 'same'; text: string } | { kind: 'choice'; mine: string; theirs: string; base: string };

export type MergeOutcome =
  { kind: 'combined'; text: string } | { kind: 'choices'; blocks: MergeBlock[] };

export type Choice = 'mine' | 'theirs' | 'both';

/** What to keep for one part: one side, both, or a text the person wrote. */
export type Resolution = Choice | { text: string };

/** Drops blank parts at both ends, so a choice shows only the paragraphs that differ. */
function trimBlank(units: string[]): { lead: string[]; core: string[]; tail: string[] } {
  let start = 0;
  let end = units.length;
  while (start < end && units[start]?.trim() === '') start++;
  while (end > start && units[end - 1]?.trim() === '') end--;
  return { lead: units.slice(0, start), core: units.slice(start, end), tail: units.slice(end) };
}

export function mergeDocument(base: string, mine: string, theirs: string): MergeOutcome {
  const blocks: MergeBlock[] = [];
  let same: string[] = [];
  const flush = () => {
    if (same.length > 0) blocks.push({ kind: 'same', text: same.join('\n') });
    same = [];
  };

  for (const region of diff3Merge(splitUnits(mine), splitUnits(base), splitUnits(theirs))) {
    if (region.ok) {
      same.push(...region.ok);
      continue;
    }
    const { a, b, o } = region.conflict;
    // Blank lines both sides agree on stay outside the choice.
    const ma = trimBlank(a);
    const mb = trimBlank(b);
    const lead = Math.min(ma.lead.length, mb.lead.length);
    const tail = Math.min(ma.tail.length, mb.tail.length);
    same.push(...a.slice(0, lead));
    const mineCore = a.slice(lead, a.length - tail);
    const theirsCore = b.slice(lead, b.length - tail);
    const baseCore = trimBlank(o).core;
    if (mineCore.join('\n') === theirsCore.join('\n')) {
      same.push(...mineCore);
    } else {
      flush();
      blocks.push({
        kind: 'choice',
        mine: mineCore.join('\n'),
        theirs: theirsCore.join('\n'),
        base: baseCore.join('\n'),
      });
    }
    same.push(...a.slice(a.length - tail));
  }
  flush();

  if (blocks.every((b) => b.kind === 'same')) {
    return { kind: 'combined', text: blocks.map((b) => b.text).join('\n') };
  }
  return { kind: 'choices', blocks };
}

/** Two texts one after the other: a blank line between paragraphs, none between list items. */
function together(first: string, second: string): string {
  if (first === '') return second;
  if (second === '') return first;
  const lastOfFirst = splitUnits(first).at(-1) ?? '';
  const firstOfSecond = splitUnits(second)[0] ?? '';
  const tight = isTightUnit(lastOfFirst) && isTightUnit(firstOfSecond);
  return `${first}${tight ? '\n' : '\n\n'}${second}`;
}

/** The text a resolution keeps for one part. */
export function resolvedText(
  block: Extract<MergeBlock, { kind: 'choice' }>,
  resolution: Resolution,
): string {
  if (typeof resolution === 'object') return resolution.text;
  if (resolution === 'mine') return block.mine;
  if (resolution === 'theirs') return block.theirs;
  return together(block.mine, block.theirs);
}

/** The document after deciding, for each part that needs it, what to keep. */
export function resolveDocument(blocks: MergeBlock[], resolutions: Resolution[]): string {
  let i = 0;
  const parts = blocks.flatMap((block) => {
    if (block.kind === 'same') return [block.text];
    const text = resolvedText(block, resolutions[i++] ?? 'mine');
    // A removed part takes the line it stood on with it.
    return text === '' ? [] : [text];
  });
  return parts.join('\n');
}
