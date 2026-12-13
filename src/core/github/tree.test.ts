import { describe, expect, it } from 'vitest';
import {
  buildDeleteEntries,
  buildMoveEntries,
  buildTree,
  EMPTY_BLOB_SHA,
  findFile,
} from './tree.ts';

describe('buildTree', () => {
  const tree = buildTree([
    { path: 'README.md', type: 'blob', sha: 'a', size: 10 },
    { path: 'docs', type: 'tree', sha: 't1' },
    { path: 'docs/chapter-10.md', type: 'blob', sha: 'b', size: 1 },
    { path: 'docs/chapter-2.md', type: 'blob', sha: 'c', size: 1 },
    { path: 'docs/img/cover.png', type: 'blob', sha: 'd', size: 1 },
    { path: 'vendor', type: 'commit', sha: 'e' },
  ]);

  it('nests files, lists folders first and sorts naturally', () => {
    expect(tree.map((n) => n.name)).toEqual(['docs', 'README.md']);
    const docs = tree[0];
    expect(docs?.kind).toBe('dir');
    if (docs?.kind !== 'dir') return;
    expect(docs.children.map((n) => n.name)).toEqual(['img', 'chapter-2.md', 'chapter-10.md']);
  });

  it('creates folders that only appear implicitly', () => {
    expect(findFile(tree, 'docs/img')?.kind).toBe('dir');
  });

  it('ignores submodules', () => {
    expect(findFile(tree, 'vendor')).toBeUndefined();
  });

  it('finds nested files', () => {
    expect(findFile(tree, 'docs/img/cover.png')).toMatchObject({ kind: 'file', sha: 'd' });
  });
});

describe('buildMoveEntries', () => {
  const tree = buildTree([
    { path: 'docs/a.md', type: 'blob', sha: 'a', mode: '100644' },
    { path: 'docs/img/x.png', type: 'blob', sha: 'x', mode: '100644' },
    { path: 'docs/.gitkeep', type: 'blob', sha: 'k', mode: '100644' },
    { path: 'docs-old/b.md', type: 'blob', sha: 'b', mode: '100644' },
  ]);

  it('moves every file inside a folder, hidden ones included, and nothing else', () => {
    const entries = buildMoveEntries(tree, 'docs', 'notes');
    expect(entries).toEqual(
      expect.arrayContaining([
        { path: 'notes/a.md', mode: '100644', type: 'blob', sha: 'a' },
        { path: 'docs/a.md', mode: '100644', type: 'blob', sha: null },
        { path: 'notes/img/x.png', mode: '100644', type: 'blob', sha: 'x' },
        { path: 'notes/.gitkeep', mode: '100644', type: 'blob', sha: 'k' },
      ]),
    );
    expect(entries).toHaveLength(6);
    expect(entries.some((e) => e.path.startsWith('docs-old'))).toBe(false);
  });

  it('moves a single file', () => {
    expect(buildMoveEntries(tree, 'docs/a.md', 'docs/b.md')).toEqual([
      { path: 'docs/b.md', mode: '100644', type: 'blob', sha: 'a' },
      { path: 'docs/a.md', mode: '100644', type: 'blob', sha: null },
    ]);
  });
});

describe('buildDeleteEntries', () => {
  const nodes = buildTree([
    { path: 'a', type: 'tree', sha: 't1', mode: '040000' },
    { path: 'a/one.md', type: 'blob', sha: 's1', mode: '100644' },
    { path: 'a/two.md', type: 'blob', sha: 's2', mode: '100644' },
    { path: 'a/b', type: 'tree', sha: 't2', mode: '040000' },
    { path: 'a/b/three.md', type: 'blob', sha: 's3', mode: '100644' },
    { path: 'c', type: 'tree', sha: 't3', mode: '040000' },
    { path: 'c/only.md', type: 'blob', sha: 's4', mode: '100644' },
  ]);

  it('deletes a file', () => {
    expect(buildDeleteEntries(nodes, 'a/one.md', '.gitkeep')).toEqual([
      { path: 'a/one.md', mode: '100644', type: 'blob', sha: null },
    ]);
  });

  it('deletes a folder with everything inside', () => {
    expect(
      buildDeleteEntries(nodes, 'a', '.gitkeep')
        .map((e) => e.path)
        .sort(),
    ).toEqual(['a/b/three.md', 'a/one.md', 'a/two.md']);
  });

  it('keeps the containing folder when it would be left empty', () => {
    expect(buildDeleteEntries(nodes, 'c/only.md', '.gitkeep')).toEqual([
      { path: 'c/only.md', mode: '100644', type: 'blob', sha: null },
      { path: 'c/.gitkeep', mode: '100644', type: 'blob', sha: EMPTY_BLOB_SHA },
    ]);
    expect(buildDeleteEntries(nodes, 'a/b', '.gitkeep').map((e) => e.path)).toEqual([
      'a/b/three.md',
    ]);
  });
});
