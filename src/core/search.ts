/**
 * Fuzzy matching for quick open: the query's characters must appear in order in the text,
 * ignoring case and accents. Matches at word starts and in a row score higher; a plain substring
 * higher still. Returns the matched positions too, so the UI can mark them.
 */

export interface FuzzyMatch {
  score: number;
  /** Indexes in the original text of the matched characters. */
  indices: number[];
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Folding can't change lengths for Latin text, but be safe: fold character by character. */
function foldChars(text: string): string[] {
  return Array.from(text, (c) => fold(c).charAt(0) || c);
}

const isBoundary = (prev: string | undefined) => prev === undefined || /[\s/\\._\-·:]/.test(prev);

export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = foldChars(query.trim());
  if (q.length === 0) return { score: 0, indices: [] };
  const t = foldChars(text);
  const original = Array.from(text);

  // A plain substring wins outright, more so at a word start.
  const joined = t.join('');
  const needle = q.join('');
  const at = joined.indexOf(needle);
  if (at !== -1) {
    const indices = q.map((_, i) => at + i);
    const boundary = isBoundary(original[at - 1]) ? 40 : 0;
    return { score: 100 + boundary + q.length * 4 - at * 0.1, indices };
  }

  const indices: number[] = [];
  let score = 0;
  let qi = 0;
  let previous = -2;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] !== q[qi]) continue;
    indices.push(ti);
    score += 1;
    if (ti === previous + 1) score += 5;
    if (isBoundary(original[ti - 1])) score += 8;
    previous = ti;
    qi++;
  }
  if (qi < q.length) return null;
  const spread = (indices.at(-1) ?? 0) - (indices[0] ?? 0);
  return { score: score - spread * 0.2, indices };
}

/**
 * A file path: the name counts double, so "plan" finds "docs/plan.md" before
 * "planning/notes.md". Indices refer to the whole path.
 */
export function fuzzyMatchPath(query: string, path: string): FuzzyMatch | null {
  const slash = path.lastIndexOf('/');
  const name = path.slice(slash + 1);
  const onName = fuzzyMatch(query, name);
  if (onName) {
    return { score: onName.score * 2, indices: onName.indices.map((i) => i + slash + 1) };
  }
  return fuzzyMatch(query, path);
}
