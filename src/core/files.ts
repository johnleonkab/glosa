/** What Glosa can do with a file. Only Markdown is editable; everything else is view-only. */
export type FileKind = 'markdown' | 'text' | 'image' | 'other';

const MARKDOWN = new Set(['md', 'markdown', 'mdown', 'mkd']);
const IMAGE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp']);
const TEXT = new Set([
  'txt',
  'json',
  'yml',
  'yaml',
  'toml',
  'csv',
  'tsv',
  'xml',
  'html',
  'css',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'swift',
  'c',
  'h',
  'cpp',
  'sh',
  'ini',
  'cfg',
  'conf',
  'env',
  'sql',
  'gitignore',
  'gitattributes',
  'editorconfig',
  'lock',
  'log',
]);
const TEXT_NAMES = new Set(['license', 'readme', 'dockerfile', 'makefile', 'changelog', 'authors']);

export function extensionOf(path: string): string {
  const name = path.split('/').pop() ?? '';
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

export function fileKind(path: string): FileKind {
  const ext = extensionOf(path);
  if (MARKDOWN.has(ext)) return 'markdown';
  if (IMAGE.has(ext)) return 'image';
  if (TEXT.has(ext)) return 'text';
  const base = (path.split('/').pop() ?? '').toLowerCase();
  if (ext === '' && TEXT_NAMES.has(base)) return 'text';
  return 'other';
}

export function isEditable(path: string): boolean {
  return fileKind(path) === 'markdown';
}

export function mimeForImage(path: string): string {
  const ext = extensionOf(path);
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'jpg') return 'image/jpeg';
  if (ext === 'ico') return 'image/x-icon';
  return `image/${ext}`;
}
