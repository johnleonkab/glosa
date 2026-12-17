/** Small, pure helpers for repository paths ("docs/notes/plan.md"). */

export function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** Joins and normalizes, resolving "." and ".."; never escapes the repository root. */
export function joinPath(...parts: string[]): string {
  const out: string[] = [];
  for (const segment of parts.join('/').split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') out.pop();
    else out.push(segment);
  }
  return out.join('/');
}

/** True for paths inside the repository ("img/a.png", "../a.png"), false for URLs and data URIs. */
export function isRepoRelative(src: string): boolean {
  return src !== '' && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(src);
}

/** Resolves an image or link path written in a document, relative to that document. */
export function resolveFromDocument(documentPath: string, src: string): string {
  const clean = decodeURIComponent(src.split(/[?#]/)[0] ?? '');
  return joinPath(dirname(documentPath), clean);
}

/** Path written into Markdown: relative to the document, with spaces encoded. */
export function relativeFromDocument(documentPath: string, targetPath: string): string {
  const from = dirname(documentPath).split('/').filter(Boolean);
  const to = targetPath.split('/');
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.slice(common).map(() => '..');
  return [...up, ...to.slice(common)].map((s) => encodeURIComponent(s)).join('/');
}

export type NameProblem = 'empty' | 'slash' | 'reserved' | 'dot';

/** Checks a single file or folder name typed by a person. */
export function checkName(name: string): NameProblem | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (/[/\\]/.test(trimmed)) return 'slash';
  if (trimmed === '.' || trimmed === '..') return 'reserved';
  // Control characters and characters Windows forbids in file names.
  // eslint-disable-next-line no-control-regex -- control characters are exactly what we reject
  if (/[\u0000-\u001f:*?"<>|]/.test(trimmed)) return 'reserved';
  if (trimmed.startsWith('.')) return 'dot';
  return null;
}

/** "Plan Q1" → "Plan Q1.md"; keeps an existing Markdown extension. */
export function withMarkdownExtension(name: string): string {
  const trimmed = name.trim();
  return /\.(md|markdown|mdown|mkd)$/i.test(trimmed) ? trimmed : `${trimmed}.md`;
}

/** Title for a new document, from its file name: "plan-q1.md" → "plan q1". */
export function titleFromFileName(name: string): string {
  return basename(name)
    .replace(/\.(md|markdown|mdown|mkd)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

/** Safe, unique file name for an uploaded asset: "Mi Foto (1).PNG" → "mi-foto-1-lq3k2a.png". */
export function assetFileName(original: string, now: number = Date.now()): string {
  const dot = original.lastIndexOf('.');
  const ext =
    dot > 0
      ? original
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
      : '';
  const stem = (dot > 0 ? original.slice(0, dot) : original)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${stem || 'imagen'}-${now.toString(36)}${ext ? `.${ext}` : ''}`;
}

/** True when a file or folder may move into `folder`: not where it already is, nor inside itself. */
export function canMoveInto(path: string, isFolder: boolean, folder: string): boolean {
  if (folder === dirname(path)) return false;
  return !(isFolder && (folder === path || folder.startsWith(`${path}/`)));
}
