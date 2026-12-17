import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../storage/types.ts';
import { createPendingViewStore, isClean, withValue, type PendingView } from './pending.ts';
import {
  applyView,
  displayFileName,
  groupRows,
  isViewFile,
  matches,
  moveKey,
  orderGroups,
  newView,
  parseView,
  propertyPath,
  sourceFolder,
  sourceFormat,
  stringifyView,
  valueOf,
  viewFileTitle,
  type Row,
} from './view.ts';

const rows: Row[] = [
  {
    path: 'plans/a.md',
    data: { status: 'draft', points: 3, tags: ['x', 'y'], date: '2026-02-01' },
  },
  { path: 'plans/b.md', data: { status: 'done', points: 10, tags: ['y'], date: '2026-01-15' } },
  { path: 'plans/sub/c.md', data: { status: null, points: 1, owner: { name: 'Ana' } } },
  { path: 'plans/d.md', data: null },
];

describe('view files', () => {
  it('recognizes them by name', () => {
    expect(isViewFile('plans/roadmap.view.glosa.yaml')).toBe(true);
    expect(isViewFile('.view.glosa.yaml')).toBe(false);
    expect(isViewFile('plans/properties.glosa.yaml')).toBe(false);
    expect(viewFileTitle('plans/roadmap.view.glosa.yaml')).toBe('roadmap');
    expect(displayFileName('a/Hoja de ruta.view.glosa.yaml')).toBe('Hoja de ruta');
    expect(displayFileName('a/b.md')).toBe('b.md');
  });

  it('reads, defaults and keeps unknown keys', () => {
    const read = parseView(`
source:
  folder: ..
  format: spec.properties.glosa.yaml
views:
  - name: Board
    layout: board
    group: status
    properties: [owner, date]
    filters:
      - { property: status, op: is-not, value: done }
      - { property: tags, op: empty }
      - { property: x, op: nonsense, value: 1 }
    sort: [date, { property: points, direction: desc }]
    color: blue
other: kept
`);
    expect(read.status).toBe('ok');
    if (read.status !== 'ok') return;
    const { file } = read;
    expect(file.folder).toBe('..');
    expect(sourceFolder('plans/sub/v.view.glosa.yaml', file)).toBe('plans');
    expect(sourceFormat('plans/sub/v.view.glosa.yaml', file)).toBe(
      'plans/sub/spec.properties.glosa.yaml',
    );
    const view = file.views[0];
    expect(view?.layout).toBe('board');
    expect(view?.filters).toEqual([
      { property: 'status', op: 'is-not', value: 'done' },
      { property: 'tags', op: 'empty' },
      { property: 'x', op: 'is', value: 1 },
    ]);
    expect(view?.sort).toEqual([
      { property: 'date', direction: 'asc' },
      { property: 'points', direction: 'desc' },
    ]);
    expect(view?.extra).toEqual({ color: 'blue' });

    const again = parseView(stringifyView(file));
    expect(again).toEqual(read);
  });

  it('starts with one view, and rejects what is not a view', () => {
    const empty = parseView('');
    expect(empty.status === 'ok' && empty.file.views).toEqual([newView('')]);
    expect(empty.status === 'ok' && empty.file.folder).toBe('.');
    expect(parseView('- a\n- b').status).toBe('invalid');
    expect(parseView('a: [').status).toBe('invalid');
  });
});

describe('values', () => {
  it('reads properties, nested ones and the file itself', () => {
    const [a, , c] = rows;
    if (!a || !c) throw new Error('rows');
    expect(valueOf(a, 'file.name')).toBe('a');
    expect(valueOf(c, 'file.folder')).toBe('plans/sub');
    expect(valueOf(c, 'owner.name')).toBe('Ana');
    expect(propertyPath(c.data, 'owner.name')).toEqual(['owner', 'name']);
    expect(propertyPath({ 'a.b': 1 }, 'a.b')).toEqual(['a.b']);
  });

  it('filters', () => {
    const pick = (f: Parameters<typeof matches>[1]) =>
      rows.filter((r) => matches(r, f)).map((r) => valueOf(r, 'file.name'));
    expect(pick({ property: 'status', op: 'is', value: 'done' })).toEqual(['b']);
    expect(pick({ property: 'status', op: 'is-not', value: 'done' })).toEqual(['a', 'c', 'd']);
    expect(pick({ property: 'tags', op: 'is', value: 'x' })).toEqual(['a']);
    expect(pick({ property: 'tags', op: 'contains', value: 'Y' })).toEqual(['a', 'b']);
    expect(pick({ property: 'status', op: 'empty' })).toEqual(['c', 'd']);
    expect(pick({ property: 'points', op: 'gt', value: 2 })).toEqual(['a', 'b']);
    expect(pick({ property: 'date', op: 'lt', value: '2026-02-01' })).toEqual(['b']);
    // An unfinished filter hides nothing.
    expect(pick({ property: 'status', op: 'is', value: '' })).toHaveLength(4);
  });

  it('sorts with empty values last', () => {
    const view = { ...newView('t'), sort: [{ property: 'points', direction: 'desc' as const }] };
    expect(applyView(rows, view).map((r) => r.path)).toEqual([
      'plans/b.md',
      'plans/a.md',
      'plans/sub/c.md',
      'plans/d.md',
    ]);
  });

  it('groups by known values first, then the rest, then no value', () => {
    const groups = groupRows(rows, 'status', ['todo', 'draft']);
    expect(groups.map((g) => [g.key, g.rows.map((r) => valueOf(r, 'file.name'))])).toEqual([
      ['todo', []],
      ['draft', ['a']],
      ['done', ['b']],
      ['', ['c', 'd']],
    ]);
    const byTag = groupRows(rows, 'tags');
    expect(byTag.map((g) => [g.key, g.rows.length])).toEqual([
      ['x', 1],
      ['y', 2],
      ['', 2],
    ]);
  });
});

describe('column order', () => {
  it('puts the chosen order first and keeps the rest', () => {
    const groups = ['a', 'b', 'c', ''].map((key) => ({ key }));
    expect(orderGroups(groups, ['c', '']).map((g) => g.key)).toEqual(['c', '', 'a', 'b']);
    expect(moveKey(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveKey(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
  });

  it('is written to the file, "no value" as null', () => {
    const read = parseView('views:\n  - layout: board\n    group: s\n    order: [done, null, 3]\n');
    expect(read.status === 'ok' && read.file.views[0]?.order).toEqual(['done', '', '3']);
    if (read.status !== 'ok') return;
    const again = parseView(stringifyView(read.file));
    expect(again.status === 'ok' && again.file.views[0]?.order).toEqual(['done', '', '3']);
  });
});

describe('pending changes', () => {
  const start: PendingView = { file: null, values: {}, baseSha: 's', updatedAt: 0 };

  it('forgets a change that goes back to the saved value', () => {
    const one = withValue(start, 'a.md', 'status', 'done', 'draft');
    expect(one.values).toEqual({ 'a.md': { status: 'done' } });
    expect(isClean(one)).toBe(false);
    const back = withValue(one, 'a.md', 'status', 'draft', 'draft');
    expect(back.values).toEqual({});
    expect(isClean(back)).toBe(true);
    expect(isClean(withValue(start, 'a.md', 'tags', [], undefined))).toBe(true);
  });

  it('is kept per view and draft', async () => {
    const store = createPendingViewStore(createMemoryStore());
    const loc = { owner: 'o', repo: 'r', branch: 'main', path: 'v.view.glosa.yaml' };
    await store.put(loc, start);
    expect(await store.get(loc)).toEqual(start);
    expect(await store.get({ ...loc, branch: 'other' })).toBeUndefined();
    await store.discard(loc);
    expect(await store.get(loc)).toBeUndefined();
  });
});
