/**
 * Pure helpers that keep a Markdown file's "shape" when it passes through the visual editor:
 * frontmatter, line endings and the final newline are kept exactly as they were.
 */

export interface MarkdownDocument {
  /** YAML (---) or TOML (+++) block at the top, verbatim including its trailing newline(s). */
  frontmatter: string | null;
  body: string;
  eol: '\n' | '\r\n';
  finalNewline: boolean;
}

const FRONTMATTER =
  /^(---|\+\+\+)[ \t]*\r?\n[\s\S]*?\r?\n\1[ \t]*(?:\r?\n)+|^(---|\+\+\+)[ \t]*\r?\n[\s\S]*?\r?\n\2[ \t]*$/;

export function splitMarkdown(source: string): MarkdownDocument {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const match = FRONTMATTER.exec(source);
  const frontmatter = match ? match[0] : null;
  const rest = match ? source.slice(match[0].length) : source;
  return {
    frontmatter,
    body: rest.replace(/\r\n/g, '\n'),
    eol,
    finalNewline: source.endsWith('\n'),
  };
}

/**
 * Collapses runs of blank lines to a single blank line, except inside fenced code blocks
 * where every character matters.
 */
export function tidyMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of lines) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (fence === null) fence = marker;
      else if (marker.startsWith(fence.charAt(0)) && marker.length >= fence.length) fence = null;
    }
    const blank = line.trim() === '';
    if (blank && fence === null && out.length > 0 && out[out.length - 1]?.trim() === '') continue;
    out.push(fence === null && blank ? '' : line);
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '');
}

/** Puts a document back together after the body was edited. */
export function joinMarkdown(doc: Omit<MarkdownDocument, 'body'>, body: string): string {
  let text = tidyMarkdown(body);
  if (doc.finalNewline && text !== '') text += '\n';
  if (doc.eol === '\r\n') text = text.replace(/\n/g, '\r\n');
  return (doc.frontmatter ?? '') + text;
}
