import type { TextAnchor } from './anchor.ts';

/**
 * How a comment thread is written into a GitHub issue. The issue reads naturally on github.com
 * (the quote, then the comment); Glosa's data travels in a hidden HTML comment at the top.
 */

export const COMMENT_LABEL = 'glosa';
const META = /^<!-- glosa:comment (\{[\s\S]*?\}) -->\n?/;
const FOOTER = '<!-- glosa:footer -->';

export interface ThreadMeta {
  v: 1;
  /** Document path when the thread was created (kept up to date on renames done in Glosa). */
  path: string;
  /** Commit the quote was taken from; null when unknown. */
  commit: string | null;
  /** Null for comments about the whole document. */
  quote: TextAnchor | null;
}

/** JSON inside an HTML comment must never contain "--". */
function encodeMeta(meta: ThreadMeta): string {
  return JSON.stringify(meta).replace(/--/g, '-\\u002d');
}

function quoteBlock(text: string): string {
  return text
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
}

export function buildIssueBody(params: {
  meta: ThreadMeta;
  text: string;
  /** "Open in Glosa" link, when known. */
  link?: { label: string; url: string };
}): string {
  const parts = [`<!-- glosa:comment ${encodeMeta(params.meta)} -->`];
  if (params.meta.quote) parts.push(quoteBlock(params.meta.quote.exact));
  parts.push(params.text.trim());
  if (params.link) parts.push(`${FOOTER}\n[${params.link.label}](${params.link.url})`);
  return parts.join('\n\n');
}

export function buildIssueTitle(prefix: string, meta: ThreadMeta, max = 90): string {
  const base = `${prefix} ${meta.path}`;
  if (!meta.quote) return base;
  const room = max - base.length - 4;
  const quote = meta.quote.exact.replace(/\s+/g, ' ').trim();
  if (room < 8) return base;
  return `${base}: «${quote.length > room ? `${quote.slice(0, room - 1)}…` : quote}»`;
}

function isAnchor(value: unknown): value is TextAnchor {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as TextAnchor).exact === 'string' &&
    typeof (value as TextAnchor).prefix === 'string' &&
    typeof (value as TextAnchor).suffix === 'string'
  );
}

/** Reads Glosa's data and the comment text back. Null for issues Glosa didn't write. */
export function parseIssueBody(body: string): { meta: ThreadMeta; text: string } | null {
  const match = META.exec(body);
  if (!match?.[1]) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.path !== 'string') return null;
  const meta: ThreadMeta = {
    v: 1,
    path: r.path,
    commit: typeof r.commit === 'string' ? r.commit : null,
    quote: isAnchor(r.quote) ? r.quote : null,
  };

  let rest = body.slice(match[0].length).replace(/\r\n/g, '\n');
  const footer = rest.indexOf(FOOTER);
  if (footer !== -1) rest = rest.slice(0, footer);
  // Drop the quote block that repeats the anchor on github.com.
  if (meta.quote) rest = rest.replace(/^\s*(?:>[^\n]*\n?)+/, '');
  return { meta, text: rest.trim() };
}

/** The same issue body pointing at a new path (after a rename). */
export function withPath(body: string, path: string): string {
  const parsed = parseIssueBody(body);
  if (!parsed) return body;
  return body.replace(META, `<!-- glosa:comment ${encodeMeta({ ...parsed.meta, path })} -->\n`);
}

/** "@ana" mentions in a comment, in order, without duplicates. */
export function mentionsIn(text: string): string[] {
  const found = text.match(/(?<![\w@])@([A-Za-z\d](?:[A-Za-z\d-]{0,38}))/g) ?? [];
  return [...new Set(found.map((m) => m.slice(1)))];
}
