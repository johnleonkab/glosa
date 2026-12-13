import { diffArrays } from 'diff';
import { splitUnits } from './units.ts';

/** One row of "what changed" in a document, part by part (paragraphs, list items…). */
export type ChangeRow =
  | { kind: 'same'; text: string }
  /** Unchanged parts left out. */
  | { kind: 'gap'; count: number }
  | { kind: 'added'; text: string }
  | { kind: 'removed'; text: string }
  | { kind: 'changed'; before: string; after: string };

const parts = (text: string) => splitUnits(text).filter((u) => u.trim() !== '');

/** What changed from `before` to `after`, with `context` unchanged parts around each change. */
export function documentChanges(before: string, after: string, context = 1): ChangeRow[] {
  const rows: ChangeRow[] = [];
  const changes = diffArrays(parts(before), parts(after));

  for (let i = 0; i < changes.length; i++) {
    const change = changes[i];
    if (!change) continue;
    if (change.removed) {
      const next = changes[i + 1];
      const added = next?.added ? next.value : [];
      if (next?.added) i++;
      const paired = Math.min(change.value.length, added.length);
      for (let j = 0; j < paired; j++) {
        rows.push({ kind: 'changed', before: change.value[j] ?? '', after: added[j] ?? '' });
      }
      for (const text of change.value.slice(paired)) rows.push({ kind: 'removed', text });
      for (const text of added.slice(paired)) rows.push({ kind: 'added', text });
    } else if (change.added) {
      for (const text of change.value) rows.push({ kind: 'added', text });
    } else {
      const same = change.value;
      const first = rows.length === 0;
      const last = i === changes.length - 1;
      const head = first ? [] : same.slice(0, context);
      const tail = last ? [] : same.slice(Math.max(head.length, same.length - context));
      const skipped = same.length - head.length - tail.length;
      for (const text of head) rows.push({ kind: 'same', text });
      if (skipped > 0) rows.push({ kind: 'gap', count: skipped });
      for (const text of tail) rows.push({ kind: 'same', text });
    }
  }
  return rows.some((r) => r.kind !== 'same' && r.kind !== 'gap') ? rows : [];
}
