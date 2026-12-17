import { parseDocument, stringify } from 'yaml';
import { basename, dirname, joinPath } from '../paths.ts';

export { moveKey } from '../order.ts';

/**
 * Views (`<name>.view.glosa.yaml`): saved ways of looking at documents through their properties,
 * as a table or a board. A view file says which documents (a folder, optionally only those a
 * properties format governs) and holds one or more views, each with its filters, order, shown
 * properties and grouping. Plain YAML, so Claude, CI and people can read and write it too.
 *
 *   source:
 *     folder: .                          # relative to the view file's folder; any depth
 *     format: spec.properties.glosa.yaml # optional, relative too: typed properties
 *   views:
 *     - name: Todo
 *       layout: table                    # table | board
 *       properties: [file.name, status, owner]
 *       filters: [{ property: status, op: is-not, value: done }]
 *       sort: [{ property: date, direction: desc }]
 *       group: status                    # table: optional; board: its columns
 *
 * Properties are names in the frontmatter; `a.b` reaches into a group. `file.name` and
 * `file.folder` are the document's own name and folder.
 */

export const VIEW_SUFFIX = '.view.glosa.yaml';

export function isViewFile(path: string): boolean {
  const name = basename(path);
  return name.endsWith(VIEW_SUFFIX) && name.length > VIEW_SUFFIX.length;
}

/** The name people gave a view: "Hoja de ruta" for "plans/Hoja de ruta.view.glosa.yaml". */
export function viewFileTitle(path: string): string {
  return basename(path).slice(0, -VIEW_SUFFIX.length);
}

/** A file's name as shown in the app: views by their own name, anything else as it is. */
export function displayFileName(path: string): string {
  return isViewFile(path) ? viewFileTitle(path) : basename(path);
}

export type Layout = 'table' | 'board';
export const LAYOUTS: readonly Layout[] = ['table', 'board'];

export type FilterOp = 'is' | 'is-not' | 'contains' | 'empty' | 'not-empty' | 'gt' | 'lt';
export const FILTER_OPS: readonly FilterOp[] = [
  'is',
  'is-not',
  'contains',
  'empty',
  'not-empty',
  'gt',
  'lt',
];
/** Operators that don't take a value. */
export const UNARY_OPS: ReadonlySet<FilterOp> = new Set(['empty', 'not-empty']);

export type FilterValue = string | number | boolean;

export interface ViewFilter {
  property: string;
  op: FilterOp;
  value?: FilterValue;
}

export interface SortRule {
  property: string;
  direction: 'asc' | 'desc';
}

export interface ViewDef {
  name: string;
  layout: Layout;
  /** Shown properties, in order (table columns, or what each card shows). Null: all found. */
  properties: string[] | null;
  filters: ViewFilter[];
  sort: SortRule[];
  /** Table: rows grouped by this property. Board: one column per value. */
  group: string | null;
  /** Board: its columns' order, by value ('' is "no value"). Others follow in their own order. */
  order: string[];
  /** Keys Glosa doesn't edit, kept as they were. */
  extra: Record<string, unknown>;
}

export interface ViewFile {
  /** Folder whose documents are shown (any depth), relative to the view file's folder. */
  folder: string;
  /** Properties format whose documents are shown (and whose kinds the properties take). */
  format: string | null;
  views: ViewDef[];
  extra: Record<string, unknown>;
}

export type ViewRead = { status: 'ok'; file: ViewFile } | { status: 'invalid'; message: string };

/** The document's own name and folder, offered next to its properties. */
export const FILE_NAME = 'file.name';
export const FILE_FOLDER = 'file.folder';
export const FILE_PROPERTIES = [FILE_NAME, FILE_FOLDER] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const omit = (node: Record<string, unknown>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(node).filter(([k]) => !keys.includes(k)));

const isFilterValue = (v: unknown): v is FilterValue =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

function readFilter(node: unknown): ViewFilter | null {
  if (!isRecord(node) || typeof node.property !== 'string') return null;
  const op = FILTER_OPS.find((o) => o === node.op) ?? 'is';
  return isFilterValue(node.value)
    ? { property: node.property, op, value: node.value }
    : { property: node.property, op };
}

function readSort(node: unknown): SortRule | null {
  if (typeof node === 'string') return { property: node, direction: 'asc' };
  if (!isRecord(node) || typeof node.property !== 'string') return null;
  return { property: node.property, direction: node.direction === 'desc' ? 'desc' : 'asc' };
}

const VIEW_KEYS = ['name', 'layout', 'properties', 'filters', 'sort', 'group', 'order'] as const;

/** A view without a name is shown with a generic one by the UI. */
function readView(node: unknown): ViewDef {
  const n = isRecord(node) ? node : {};
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
  return {
    name: typeof n.name === 'string' ? n.name.trim() : '',
    layout: n.layout === 'board' ? 'board' : 'table',
    properties: Array.isArray(n.properties)
      ? n.properties.filter((p): p is string => typeof p === 'string')
      : null,
    filters: list(n.filters).flatMap((f) => readFilter(f) ?? []),
    sort: list(n.sort).flatMap((s) => readSort(s) ?? []),
    group: typeof n.group === 'string' && n.group ? n.group : null,
    order: list(n.order).flatMap((v) => (v === null ? [''] : isFilterValue(v) ? [String(v)] : [])),
    extra: omit(n, VIEW_KEYS),
  };
}

/** A new view: a table of everything, or a board grouped by `group`. */
export function newView(name: string, layout: Layout = 'table', group: string | null = null) {
  return {
    name,
    layout,
    properties: null,
    filters: [],
    sort: [],
    group,
    order: [],
    extra: {},
  } satisfies ViewDef;
}

export function parseView(text: string): ViewRead {
  const doc = parseDocument(text, { schema: 'core' });
  if (doc.errors.length > 0) {
    return { status: 'invalid', message: doc.errors[0]?.message ?? 'Invalid YAML' };
  }
  let data: unknown;
  try {
    data = doc.toJS({ maxAliasCount: 50 });
  } catch (error) {
    return { status: 'invalid', message: error instanceof Error ? error.message : String(error) };
  }
  data ??= {};
  if (!isRecord(data)) return { status: 'invalid', message: 'A view file is a set of keys.' };
  const source = isRecord(data.source) ? data.source : {};
  const views = Array.isArray(data.views) ? data.views.map(readView) : [];
  return {
    status: 'ok',
    file: {
      folder: typeof source.folder === 'string' ? source.folder : '.',
      format: typeof source.format === 'string' && source.format ? source.format : null,
      views: views.length > 0 ? views : [newView('')],
      extra: omit(data, ['source', 'views']),
    },
  };
}

function writeView(view: ViewDef): Record<string, unknown> {
  const node: Record<string, unknown> = { name: view.name, layout: view.layout };
  if (view.properties) node.properties = view.properties;
  if (view.filters.length > 0) {
    node.filters = view.filters.map((f) =>
      f.value === undefined || UNARY_OPS.has(f.op)
        ? { property: f.property, op: f.op }
        : { property: f.property, op: f.op, value: f.value },
    );
  }
  if (view.sort.length > 0) {
    node.sort = view.sort.map((s) => ({ property: s.property, direction: s.direction }));
  }
  if (view.group) node.group = view.group;
  if (view.order.length > 0) node.order = view.order.map((k) => (k === '' ? null : k));
  return { ...node, ...view.extra };
}

export function stringifyView(file: ViewFile): string {
  const source: Record<string, unknown> = { folder: file.folder };
  if (file.format) source.format = file.format;
  const data = { source, views: file.views.map(writeView), ...file.extra };
  const header = [
    '# Vista de Glosa: documentos de la carpeta (y subcarpetas) como tabla o tablero.',
    '# Glosa view: the folder’s documents (and subfolders’) as a table or a board.',
    '# layout: table | board · filters op: is, is-not, contains, empty, not-empty, gt, lt',
  ].join('\n');
  return `${header}\n${stringify(data, { lineWidth: 0, flowCollectionPadding: false })}`;
}

// ---------------------------------------------------------------------------------------------
// Which documents

/** The view's folder as a repository path ('' is the root). */
export function sourceFolder(viewPath: string, file: ViewFile): string {
  return joinPath(dirname(viewPath), file.folder);
}

/** The format's path in the repository, if the view names one. */
export function sourceFormat(viewPath: string, file: ViewFile): string | null {
  return file.format === null ? null : joinPath(dirname(viewPath), file.format);
}

/** True when `path` is inside `folder` (at any depth). */
export function isInside(folder: string, path: string): boolean {
  return folder === '' || path.startsWith(`${folder}/`);
}

// ---------------------------------------------------------------------------------------------
// Values

/** A document as a view sees it. */
export interface Row {
  path: string;
  /** Its properties, or null when they can't be read (broken YAML). */
  data: Record<string, unknown> | null;
}

export function valueOf(row: Row, property: string): unknown {
  if (property === FILE_NAME) return basename(row.path).replace(/\.md$/i, '');
  if (property === FILE_FOLDER) return dirname(row.path);
  if (!row.data) return undefined;
  if (property in row.data) return row.data[property];
  let node: unknown = row.data;
  for (const key of property.split('.')) {
    if (!isRecord(node)) return undefined;
    node = node[key];
  }
  return node;
}

/** Where a property lives in the frontmatter, as frontmatter.ts paths it. */
export function propertyPath(data: Record<string, unknown> | null, property: string): string[] {
  return data && property in data ? [property] : property.split('.');
}

export function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** A value as plain text (lists joined with commas). */
export function textOf(value: unknown): string {
  if (isEmpty(value)) return '';
  if (Array.isArray(value)) return value.map(textOf).join(', ');
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

const NUMERIC = /^-?\d+(?:\.\d+)?$/;

/** Compares two values: numbers as numbers, anything else as text (ISO dates sort right). */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = textOf(a);
  const y = textOf(b);
  if (NUMERIC.test(x) && NUMERIC.test(y)) return Number(x) - Number(y);
  return x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
}

const same = (value: unknown, wanted: FilterValue) => textOf(value) === textOf(wanted);

export function matches(row: Row, filter: ViewFilter): boolean {
  const value = valueOf(row, filter.property);
  const wanted = filter.value;
  switch (filter.op) {
    case 'empty':
      return isEmpty(value);
    case 'not-empty':
      return !isEmpty(value);
    default:
      break;
  }
  // A filter still being written doesn't hide anything.
  if (wanted === undefined || wanted === '') return true;
  const items = Array.isArray(value) ? value : [value];
  switch (filter.op) {
    case 'is':
      return items.some((v) => same(v, wanted));
    case 'is-not':
      return !items.some((v) => same(v, wanted));
    case 'contains': {
      const needle = textOf(wanted).toLowerCase();
      return items.some((v) => textOf(v).toLowerCase().includes(needle));
    }
    case 'gt':
      return !isEmpty(value) && compareValues(value, wanted) > 0;
    case 'lt':
      return !isEmpty(value) && compareValues(value, wanted) < 0;
  }
}

/** The rows a view shows, filtered and sorted. Empty values always go last. */
export function applyView<T extends Row>(rows: readonly T[], view: ViewDef): T[] {
  const kept = rows.filter((row) => view.filters.every((f) => matches(row, f)));
  const rules = [...view.sort, { property: FILE_NAME, direction: 'asc' } as const];
  return kept.sort((a, b) => {
    for (const rule of rules) {
      const x = valueOf(a, rule.property);
      const y = valueOf(b, rule.property);
      if (isEmpty(x) !== isEmpty(y)) return isEmpty(x) ? 1 : -1;
      const order = compareValues(x, y);
      if (order !== 0) return rule.direction === 'desc' ? -order : order;
    }
    return a.path.localeCompare(b.path);
  });
}

/** Group key for a value: its text, '' for no value. Booleans as "true"/"false". */
export function groupKey(value: unknown): string {
  return isEmpty(value) ? '' : textOf(value);
}

export interface Group<T> {
  /** '' holds the rows without a value. */
  key: string;
  rows: T[];
}

/**
 * Rows by the value of `property`, keeping their order. `known` values come first, in their
 * order, even without rows (a board's columns); then other values found; then "no value".
 * A list puts the row in the group of each of its items.
 */
export function groupRows<T extends Row>(
  rows: readonly T[],
  property: string,
  known: readonly string[] = [],
): Group<T>[] {
  const groups = new Map<string, T[]>(known.map((k) => [k, []]));
  const found: string[] = [];
  let empty: T[] = [];
  for (const row of rows) {
    const value = valueOf(row, property);
    const keys = Array.isArray(value) && value.length > 0 ? value.map(groupKey) : [groupKey(value)];
    for (const key of new Set(keys)) {
      if (key === '') {
        empty = [...empty, row];
        continue;
      }
      const list = groups.get(key);
      if (list) list.push(row);
      else {
        groups.set(key, [row]);
        found.push(key);
      }
    }
  }
  const ordered = [...known, ...found.sort((a, b) => compareValues(a, b))];
  return [
    ...ordered.map((key) => ({ key, rows: groups.get(key) ?? [] })),
    { key: '', rows: empty },
  ];
}

/** Groups in a chosen order: those named in `order` first, as listed; the rest keep theirs. */
export function orderGroups<G extends { key: string }>(
  groups: readonly G[],
  order: readonly string[],
): G[] {
  const rank = (g: G) => {
    const i = order.indexOf(g.key);
    return i === -1 ? order.length : i;
  };
  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i)
    .map(({ g }) => g);
}

/** Every property the rows use, in first-seen order (top level only). */
export function propertiesOf(rows: readonly Row[]): string[] {
  const seen = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row.data ?? {})) seen.add(key);
  return [...seen];
}

/**
 * A new view file for a folder: a table of everything and, when the folder's format has a
 * property with options (a status, say), a board by it. `format` is the format's file name in
 * the same folder, if there is one.
 */
export function starterView(
  format: { name: string; boardBy: string | null } | null,
  names: { table: string; board: string },
): ViewFile {
  const views = [newView(names.table)];
  if (format?.boardBy) views.push(newView(names.board, 'board', format.boardBy));
  return { folder: '.', format: format?.name ?? null, views, extra: {} };
}
