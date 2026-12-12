const PALETTE_SIZE = 8;
const MARKDOWN = new Set(['md', 'markdown', 'mdown', 'mkd']);

/** The extension shown for a file name, or null (no extension, dotfiles, very long ones). */
export function extensionLabel(name: string): string | null {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  const ext = name.slice(dot + 1).toLowerCase();
  if (ext.length === 0 || ext.length > 5) return null;
  return ext;
}

/** Same extension, same color, everywhere: a stable hash into the file-type palette. */
export function extensionColor(ext: string): number {
  if (MARKDOWN.has(ext)) return 1;
  let hash = 0;
  for (const ch of ext) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (hash % PALETTE_SIZE) + 1;
}
