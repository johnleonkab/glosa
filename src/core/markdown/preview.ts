import { splitMarkdown } from './document.ts';

export interface DocumentPreview {
  /** First heading, if the document starts with one. */
  title: string | null;
  /** First lines of prose, as plain text. */
  lines: string[];
}

/** Markdown inline syntax → plain text, good enough for a thumbnail. */
function plain(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The beginning of a document as a title and a few lines of plain text, for thumbnails.
 * Skips frontmatter, code blocks, tables, images, badges and HTML-only lines.
 */
export function documentPreview(markdown: string, maxLines = 4): DocumentPreview {
  const { body } = splitMarkdown(markdown);
  let title: string | null = null;
  const lines: string[] = [];
  let inFence = false;

  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || line === '' || line.startsWith('|') || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      const text = plain(heading[1] ?? '');
      if (title === null && lines.length === 0 && text) title = text;
      else if (text) lines.push(text);
    } else {
      const text = plain(line.replace(/^([-*+]|\d+\.)\s+(\[[ xX]\]\s+)?/, '').replace(/^>\s?/, ''));
      if (text) lines.push(text);
    }
    if (lines.length >= maxLines) break;
  }
  return { title, lines };
}
