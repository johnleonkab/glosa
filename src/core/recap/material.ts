import type { RecapChanges, RecapDiff } from '../github/recap.ts';
import type { RecapRange } from './range.ts';
import { MAX_MATERIAL_CHARS } from './types.ts';

/**
 * What the AI reads to write a recap: plain text with the versions, the publish proposals and
 * the changes that matter most. Every version and proposal carries an id (V1, P12) the answer
 * must cite, so each point of the recap links to what it comes from.
 */

const MAX_DIFFS_CHARS = 60_000;
const MAX_PATCH_CHARS = 4_000;
const MAX_BODY_CHARS = 1_200;
const MAX_LISTED_FILES = 80;

/** Files whose changes say nothing to a reader: written by tools, not by people. */
const NOISE =
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|composer\.lock|Gemfile\.lock|Cargo\.lock|poetry\.lock|uv\.lock|go\.sum|\.gitkeep)$|\.(min\.(js|css)|map|snap)$|(^|\/)(node_modules|dist|vendor)\//;

const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max).trimEnd()}\n[…]`;

/** The changes worth reading, documents first and then the largest, within the size allowed. */
export function pickDiffs(diffs: readonly RecapDiff[], maxChars = MAX_DIFFS_CHARS) {
  const isDocument = (d: RecapDiff) => /\.(md|markdown)$/i.test(d.path);
  const ranked = diffs
    .filter((d) => d.patch !== null && !NOISE.test(d.path))
    .sort(
      (a, b) =>
        Number(isDocument(b)) - Number(isDocument(a)) ||
        b.additions + b.deletions - (a.additions + a.deletions),
    );
  const shown: (RecapDiff & { patch: string })[] = [];
  let left = maxChars;
  for (const diff of ranked) {
    const patch = clip(diff.patch ?? '', MAX_PATCH_CHARS);
    if (patch.length > left) continue;
    left -= patch.length;
    shown.push({ ...diff, patch });
  }
  const picked = new Set(shown.map((d) => `${d.draft ?? ''}\n${d.path}`));
  return { shown, rest: diffs.filter((d) => !picked.has(`${d.draft ?? ''}\n${d.path}`)) };
}

export function recapMaterial(
  changes: RecapChanges,
  range: Pick<RecapRange, 'from' | 'to'>,
  /** A draft's name as people read it. */
  nameOf: (draft: string) => string,
): string {
  const place = (draft: string | null) =>
    draft === null ? 'published version' : `draft "${nameOf(draft)}"`;
  const parts: string[] = [
    `PERIOD: ${new Date(range.from).toISOString()} to ${new Date(range.to).toISOString()}`,
  ];

  if (changes.versions.length > 0) {
    parts.push(
      '## VERSIONS SAVED (newest first)',
      ...changes.versions.map((v) =>
        [
          `[${v.id}] ${v.date} by ${v.authorLogin ?? v.authorName}, in the ${place(v.draft)}: ${clip(v.title, 300)}`,
          ...(v.body ? [clip(v.body, MAX_BODY_CHARS)] : []),
        ].join('\n'),
      ),
    );
  }
  if (changes.moreVersions > 0) {
    parts.push(`(${String(changes.moreVersions)} more versions are not listed.)`);
  }
  if (changes.proposals.length > 0) {
    parts.push(
      '## PUBLISH PROPOSALS',
      ...changes.proposals.map((p) =>
        [
          `[${p.id}] #${String(p.number)} by ${p.author ?? 'unknown'}, ${p.state}, opened ${p.createdAt}, from the ${place(p.draft)}: ${clip(p.title, 300)}`,
          ...(p.body ? [clip(p.body, MAX_BODY_CHARS)] : []),
        ].join('\n'),
      ),
    );
  }
  const { shown, rest } = pickDiffs(changes.diffs);
  if (shown.length > 0) {
    parts.push(
      '## MAIN CHANGES (lines with - were removed, lines with + were added)',
      ...shown.map((d) => `### ${d.path} (${d.change}) in the ${place(d.draft)}\n${d.patch}`),
    );
  }
  if (rest.length > 0) {
    parts.push(
      '## OTHER FILES CHANGED',
      ...rest
        .slice(0, MAX_LISTED_FILES)
        .map(
          (d) =>
            `${d.path} (${d.change}, +${String(d.additions)} -${String(d.deletions)}) in the ${place(d.draft)}`,
        ),
    );
    if (rest.length > MAX_LISTED_FILES) {
      parts.push(`(and ${String(rest.length - MAX_LISTED_FILES)} more files)`);
    }
  }
  if (changes.moreDrafts > 0) {
    parts.push(`(${String(changes.moreDrafts)} more drafts changed and are not listed.)`);
  }
  return clip(parts.join('\n\n'), MAX_MATERIAL_CHARS - 10);
}
