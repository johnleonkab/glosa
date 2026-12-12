import { describe, expect, it } from 'vitest';
import { buildTree, findFile } from './tree.ts';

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
