import type { BlobMode, TreeDir, TreeFile, TreeNode } from './types.ts';

export interface FlatEntry {
  path: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
  mode?: string;
}

function toBlobMode(mode: string | undefined): BlobMode {
  return mode === '100755' || mode === '120000' ? mode : '100644';
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function sortNodes(nodes: TreeNode[]): void {
  nodes.sort((a, b) =>
    a.kind === b.kind ? collator.compare(a.name, b.name) : a.kind === 'dir' ? -1 : 1,
  );
  for (const node of nodes) if (node.kind === 'dir') sortNodes(node.children);
}

/** Turns GitHub's flat recursive tree into nested folders, folders first, natural sort. */
export function buildTree(entries: readonly FlatEntry[]): TreeNode[] {
  const root: TreeNode[] = [];
  const dirs = new Map<string, TreeDir>();

  const dirFor = (path: string): TreeNode[] => {
    if (path === '') return root;
    const existing = dirs.get(path);
    if (existing) return existing.children;
    const slash = path.lastIndexOf('/');
    const parent = dirFor(slash === -1 ? '' : path.slice(0, slash));
    const dir: TreeDir = { kind: 'dir', name: path.slice(slash + 1), path, children: [] };
    dirs.set(path, dir);
    parent.push(dir);
    return dir.children;
  };

  for (const entry of entries) {
    const slash = entry.path.lastIndexOf('/');
    const parentPath = slash === -1 ? '' : entry.path.slice(0, slash);
    if (entry.type === 'tree') {
      dirFor(entry.path);
    } else if (entry.type === 'blob') {
      dirFor(parentPath).push({
        kind: 'file',
        name: entry.path.slice(slash + 1),
        path: entry.path,
        sha: entry.sha,
        size: entry.size ?? 0,
        mode: toBlobMode(entry.mode),
      });
    }
    // 'commit' entries are git submodules; Glosa ignores them for now.
  }

  sortNodes(root);
  return root;
}

export function findFile(nodes: readonly TreeNode[], path: string): TreeNode | undefined {
  for (const node of nodes) {
    if (node.path === path) return node;
    if (node.kind === 'dir' && path.startsWith(`${node.path}/`))
      return findFile(node.children, path);
  }
  return undefined;
}

/** Every file at or under a path (a file, or all files inside a folder, at any depth). */
export function filesUnder(nodes: readonly TreeNode[], path: string): TreeFile[] {
  const node = findFile(nodes, path);
  if (!node) return [];
  if (node.kind === 'file') return [node];
  const out: TreeFile[] = [];
  const walk = (list: readonly TreeNode[]) => {
    for (const n of list) {
      if (n.kind === 'file') out.push(n);
      else walk(n.children);
    }
  };
  walk(node.children);
  return out;
}

export interface MoveEntry {
  path: string;
  mode: BlobMode;
  type: 'blob';
  /** null deletes the path. */
  sha: string | null;
}

/**
 * Tree entries that move a file or folder from one path to another in a single commit:
 * each file is added at its new path (same content) and removed from the old one.
 */
export function buildMoveEntries(
  nodes: readonly TreeNode[],
  from: string,
  to: string,
): MoveEntry[] {
  const files = filesUnder(nodes, from);
  return files.flatMap((file) => {
    const target = to + file.path.slice(from.length);
    return [
      { path: target, mode: file.mode, type: 'blob' as const, sha: file.sha },
      { path: file.path, mode: file.mode, type: 'blob' as const, sha: null },
    ];
  });
}

/** Git's ID for an empty file: a folder's hidden `.gitkeep` points to it. */
export const EMPTY_BLOB_SHA = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';

/**
 * Tree entries that delete a file or a folder (everything inside it) in a single commit. If that
 * would leave the containing folder empty, a hidden `.gitkeep` keeps it (Git has no empty folders).
 */
export function buildDeleteEntries(
  nodes: readonly TreeNode[],
  path: string,
  keepFile: string,
): MoveEntry[] {
  const files = filesUnder(nodes, path);
  const entries: MoveEntry[] = files.map((f) => ({
    path: f.path,
    mode: f.mode,
    type: 'blob' as const,
    sha: null,
  }));
  const slash = path.lastIndexOf('/');
  const parent = slash === -1 ? '' : path.slice(0, slash);
  if (parent !== '' && files.length > 0) {
    const gone = new Set(files.map((f) => f.path));
    const left = filesUnder(nodes, parent).filter((f) => !gone.has(f.path));
    if (left.length === 0) {
      entries.push({
        path: `${parent}/${keepFile}`,
        mode: '100644',
        type: 'blob',
        sha: EMPTY_BLOB_SHA,
      });
    }
  }
  return entries;
}
