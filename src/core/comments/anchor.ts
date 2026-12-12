/**
 * Anchoring comments to text that keeps changing, the W3C Web Annotation way
 * (TextQuoteSelector): the quoted text plus a little context on each side.
 * Offsets are in the document's plain text.
 */

export interface TextAnchor {
  exact: string;
  prefix: string;
  suffix: string;
}

export interface TextRange {
  start: number;
  end: number;
}

const CONTEXT = 32;

export function createAnchor(text: string, start: number, end: number): TextAnchor {
  return {
    exact: text.slice(start, end),
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
  };
}

/** Length of the common ending of a and b. */
function commonSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

/** Length of the common beginning of a and b. */
function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/**
 * Finds the anchor in the current text. With several matches, the one whose surroundings look
 * most like the original context wins. Null when the quoted text no longer exists.
 */
export function locateAnchor(text: string, anchor: TextAnchor): TextRange | null {
  if (anchor.exact === '') return null;
  let best: TextRange | null = null;
  let bestScore = -1;
  for (let i = text.indexOf(anchor.exact); i !== -1; i = text.indexOf(anchor.exact, i + 1)) {
    const end = i + anchor.exact.length;
    const score =
      commonSuffix(text.slice(Math.max(0, i - anchor.prefix.length), i), anchor.prefix) +
      commonPrefix(text.slice(end, end + anchor.suffix.length), anchor.suffix);
    if (score > bestScore) {
      best = { start: i, end };
      bestScore = score;
    }
  }
  return best;
}
