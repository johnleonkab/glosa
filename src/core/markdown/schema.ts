import { parseDocument, stringify } from 'yaml';
import { basename, dirname, joinPath } from '../paths.ts';
import type { FrontmatterEdit, PropPath } from './frontmatter.ts';

/**
 * A folder's properties format: `properties.glosa.yaml` next to the documents it governs.
 * It is JSON Schema (written in YAML), so editors, CI checks and Claude can read it too.
 * It applies to the Markdown files directly in that folder (not subfolders), except README.md
 * and the files listed under `x-glosa.exclude`. Every document has exactly its properties.
 */

export const SCHEMA_FILE = 'properties.glosa.yaml';

export type FieldType =
  'text' | 'number' | 'boolean' | 'date' | 'datetime' | 'url' | 'email' | 'list' | 'group';

export const FIELD_TYPES: readonly FieldType[] = [
  'text',
  'number',
  'boolean',
  'date',
  'datetime',
  'url',
  'email',
  'list',
  'group',
];

export interface SchemaField {
  key: string;
  type: FieldType;
  /** Must have a value (not just be present). */
  required: boolean;
  /** Allowed values for text, or for each item of a list. Empty: anything. */
  options: string[];
  /** Value for documents that don't have one yet; undefined: none. */
  default?: unknown;
  /** Whole numbers only. */
  integer: boolean;
  title: string | null;
  /** Properties inside a group. */
  fields: SchemaField[];
  /** JSON Schema keywords Glosa doesn't edit, kept as they were. */
  extra: Record<string, unknown>;
}

export interface PropertiesSchema {
  fields: SchemaField[];
  /** File names in the folder that don't follow the format (README.md never does). */
  exclude: string[];
  extra: Record<string, unknown>;
}

export type SchemaRead =
  { status: 'ok'; schema: PropertiesSchema } | { status: 'invalid'; message: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const HANDLED = new Set([
  'type',
  'format',
  'enum',
  'title',
  'default',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'minLength',
  'minItems',
]);
const TOP_HANDLED = new Set([...HANDLED, '$schema', 'x-glosa']);

function extraOf(node: Record<string, unknown>, handled: Set<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(node).filter(([k]) => !handled.has(k)));
}

function readField(key: string, node: unknown): SchemaField {
  const n = isRecord(node) ? node : {};
  const types = (Array.isArray(n.type) ? n.type : [n.type]).filter(
    (t): t is string => typeof t === 'string',
  );
  const nullable = types.includes('null');
  const base = types.find((t) => t !== 'null') ?? 'string';
  const strings = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  const field: SchemaField = {
    key,
    type: 'text',
    required: !nullable,
    options: strings(n.enum),
    integer: base === 'integer',
    title: typeof n.title === 'string' ? n.title : null,
    fields: [],
    extra: extraOf(n, HANDLED),
  };
  if ('default' in n) field.default = n.default;
  if (base === 'number' || base === 'integer') field.type = 'number';
  else if (base === 'boolean') field.type = 'boolean';
  else if (base === 'array') {
    field.type = 'list';
    field.options = isRecord(n.items) ? strings(n.items.enum) : [];
  } else if (base === 'object') {
    field.type = 'group';
    field.required = true;
    field.fields = readFields(n.properties);
  } else if (n.format === 'date') field.type = 'date';
  else if (n.format === 'date-time') field.type = 'datetime';
  else if (n.format === 'uri') field.type = 'url';
  else if (n.format === 'email') field.type = 'email';
  return field;
}

function readFields(properties: unknown): SchemaField[] {
  return isRecord(properties) ? Object.entries(properties).map(([k, v]) => readField(k, v)) : [];
}

export function parseSchema(text: string): SchemaRead {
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
  if (!isRecord(data)) return { status: 'invalid', message: 'The format is not a JSON Schema.' };
  if (data.type !== undefined && data.type !== 'object') {
    return { status: 'invalid', message: 'The format must describe an object.' };
  }
  const glosa = isRecord(data['x-glosa']) ? data['x-glosa'] : {};
  return {
    status: 'ok',
    schema: {
      fields: readFields(data.properties),
      exclude: Array.isArray(glosa.exclude)
        ? glosa.exclude.filter((x): x is string => typeof x === 'string')
        : [],
      extra: extraOf(data, TOP_HANDLED),
    },
  };
}

function writeField(field: SchemaField): Record<string, unknown> {
  const node: Record<string, unknown> = {};
  if (field.title) node.title = field.title;
  const base =
    field.type === 'number'
      ? field.integer
        ? 'integer'
        : 'number'
      : field.type === 'boolean'
        ? 'boolean'
        : field.type === 'list'
          ? 'array'
          : field.type === 'group'
            ? 'object'
            : 'string';
  // A group is never empty: its own properties must be there (as Glosa checks).
  node.type = field.required || field.type === 'group' ? base : [base, 'null'];
  const format = { date: 'date', datetime: 'date-time', url: 'uri', email: 'email' } as const;
  if (field.type in format) node.format = format[field.type as keyof typeof format];
  if (field.type === 'text' && field.required) node.minLength = 1;
  if (field.type === 'text' && field.options.length > 0) {
    node.enum = field.required ? field.options : [...field.options, null];
  }
  if (field.type === 'list') {
    node.items = {
      type: 'string',
      ...(field.options.length > 0 ? { enum: field.options } : {}),
    };
    if (field.required) node.minItems = 1;
  }
  if (field.type === 'group') {
    node.properties = Object.fromEntries(field.fields.map((f) => [f.key, writeField(f)]));
    node.required = field.fields.map((f) => f.key);
    node.additionalProperties = false;
  }
  if (field.default !== undefined) node.default = field.default;
  return { ...node, ...field.extra };
}

const HEADER =
  ' Formato de las propiedades de los documentos .md de esta carpeta (Glosa).\n' +
  ' Properties format for the .md documents in this folder (Glosa). JSON Schema:\n' +
  ' every document has exactly these properties; README.md and x-glosa.exclude are left out.';

export function stringifySchema(schema: PropertiesSchema): string {
  const data: Record<string, unknown> = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    ...schema.extra,
    type: 'object',
    properties: Object.fromEntries(schema.fields.map((f) => [f.key, writeField(f)])),
    required: schema.fields.map((f) => f.key),
    additionalProperties: false,
  };
  if (schema.exclude.length > 0) data['x-glosa'] = { exclude: schema.exclude };
  const body = stringify(data, { lineWidth: 0, nullStr: 'null' });
  return `${HEADER.split('\n')
    .map((l) => `#${l}`)
    .join('\n')}\n${body}`;
}

/** Where the format for a document would be. */
export function schemaPathFor(documentPath: string): string {
  return joinPath(dirname(documentPath), SCHEMA_FILE);
}

/** True when the folder's format governs this document. */
export function governs(schema: PropertiesSchema, documentPath: string): boolean {
  const name = basename(documentPath).toLowerCase();
  if (name === 'readme.md') return false;
  return !schema.exclude.some((e) => e.toLowerCase() === name);
}

// ---------------------------------------------------------------------------------------------
// Checking documents

export type IssueKind =
  /** The property isn't there at all. */
  | 'missing'
  /** The document has a property the format doesn't. */
  | 'extra'
  /** A required property without a value. */
  | 'empty'
  /** A value of another kind (text where a number goes…). */
  | 'type'
  /** A value that isn't one of the options. */
  | 'option';

export interface Issue {
  path: string[];
  kind: IssueKind;
}

const isEmpty = (v: unknown) =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function fits(field: SchemaField, value: unknown): IssueKind | null {
  switch (field.type) {
    case 'text':
      if (typeof value !== 'string') return 'type';
      return field.options.length > 0 && !field.options.includes(value) ? 'option' : null;
    case 'number':
      if (typeof value !== 'number') return 'type';
      return field.integer && !Number.isInteger(value) ? 'type' : null;
    case 'boolean':
      return typeof value === 'boolean' ? null : 'type';
    case 'date':
      return typeof value === 'string' && DATE.test(value) ? null : 'type';
    case 'datetime':
      return typeof value === 'string' && (DATETIME.test(value) || DATE.test(value))
        ? null
        : 'type';
    case 'url':
      return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value) ? null : 'type';
    case 'email':
      return typeof value === 'string' && /^[^\s@]+@[^\s@]+$/.test(value) ? null : 'type';
    case 'list':
      if (!Array.isArray(value)) return 'type';
      if (!value.every((item) => typeof item === 'string')) return 'type';
      return field.options.length > 0 && !value.every((item) => field.options.includes(item))
        ? 'option'
        : null;
    case 'group':
      return isRecord(value) ? null : 'type';
  }
}

function check(fields: SchemaField[], data: Record<string, unknown>, at: string[]): Issue[] {
  const issues: Issue[] = [];
  const known = new Set(fields.map((f) => f.key));
  for (const field of fields) {
    const path = [...at, field.key];
    if (!(field.key in data)) {
      issues.push({ path, kind: 'missing' });
      continue;
    }
    const value = data[field.key];
    if (isEmpty(value)) {
      if (field.required) issues.push({ path, kind: 'empty' });
      // An empty group still owes its properties.
      if (field.type === 'group') issues.push(...check(field.fields, {}, path));
      continue;
    }
    const problem = fits(field, value);
    if (problem) issues.push({ path, kind: problem });
    else if (field.type === 'group' && isRecord(value)) {
      issues.push(...check(field.fields, value, path));
    }
  }
  for (const key of Object.keys(data)) {
    if (!known.has(key)) issues.push({ path: [...at, key], kind: 'extra' });
  }
  return issues;
}

/** Everything in a document's properties that doesn't follow the format. */
export function validate(schema: PropertiesSchema, data: Record<string, unknown>): Issue[] {
  return check(schema.fields, data, []);
}

/** The value a new property starts with: its default, or empty. */
export function startValue(field: SchemaField): unknown {
  if (field.default !== undefined) return field.default;
  if (field.type === 'group') {
    return Object.fromEntries(field.fields.map((f) => [f.key, startValue(f)]));
  }
  return null;
}

export function fieldAt(fields: SchemaField[], path: PropPath): SchemaField | undefined {
  let list = fields;
  let found: SchemaField | undefined;
  for (const key of path) {
    found = list.find((f) => f.key === key);
    if (!found) return undefined;
    list = found.fields;
  }
  return found;
}

/** Edits that add every missing property with its start value. Nothing else is touched. */
export function fillMissing(
  schema: PropertiesSchema,
  data: Record<string, unknown>,
): FrontmatterEdit[] {
  return validate(schema, data).flatMap((issue): FrontmatterEdit[] => {
    if (issue.kind !== 'missing') return [];
    const field = fieldAt(schema.fields, issue.path);
    return field ? [{ kind: 'set', path: issue.path, value: startValue(field) }] : [];
  });
}

// ---------------------------------------------------------------------------------------------
// Building a format from existing documents

function inferType(value: unknown): FieldType {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (Array.isArray(value)) return 'list';
  if (isRecord(value)) return 'group';
  if (typeof value === 'string') {
    if (DATE.test(value)) return 'date';
    if (DATETIME.test(value)) return 'datetime';
    if (/^https?:\/\/\S+$/i.test(value)) return 'url';
  }
  return 'text';
}

export function newField(key: string, type: FieldType = 'text'): SchemaField {
  return {
    key,
    type,
    required: type === 'group',
    options: [],
    integer: false,
    title: null,
    fields: [],
    extra: {},
  };
}

function inferFields(datas: Record<string, unknown>[]): SchemaField[] {
  const order: string[] = [];
  const values = new Map<string, unknown[]>();
  for (const data of datas) {
    for (const [key, value] of Object.entries(data)) {
      if (!values.has(key)) {
        order.push(key);
        values.set(key, []);
      }
      if (!isEmpty(value)) values.get(key)?.push(value);
    }
  }
  return order.map((key) => {
    const seen = values.get(key) ?? [];
    const types = new Set(seen.map(inferType));
    const type: FieldType = types.size === 1 ? (types.values().next().value ?? 'text') : 'text';
    const field = newField(key, type);
    if (type === 'number') field.integer = seen.every((v) => Number.isInteger(v));
    if (
      type === 'list' &&
      !seen.every((v) => Array.isArray(v) && v.every((i) => typeof i === 'string'))
    ) {
      field.type = 'text';
    }
    if (type === 'group') field.fields = inferFields(seen.filter(isRecord));
    return field;
  });
}

/** A format with every property the documents use, typed by their values; nothing required. */
export function inferSchema(datas: Record<string, unknown>[]): PropertiesSchema {
  return { fields: inferFields(datas), exclude: [], extra: {} };
}

// ---------------------------------------------------------------------------------------------
// Changing the format, and the documents with it

/** A field being edited, remembering where it was in the saved format (null: new). */
export interface DraftField extends Omit<SchemaField, 'fields'> {
  origin: string[] | null;
  fields: DraftField[];
}

export function toDraft(fields: SchemaField[], at: string[] = []): DraftField[] {
  return fields.map((f) => ({
    ...f,
    origin: [...at, f.key],
    fields: toDraft(f.fields, [...at, f.key]),
  }));
}

export function fromDraft(fields: DraftField[]): SchemaField[] {
  return fields.map(({ origin: _origin, fields: inner, ...f }) => ({
    ...f,
    fields: fromDraft(inner),
  }));
}

export type SchemaChange =
  /** New property: added to every document (path in new names). */
  | { kind: 'add'; path: string[]; value: unknown }
  /** Renamed (path in old names). */
  | { kind: 'rename'; path: string[]; to: string }
  /** Removed (path in old names). */
  | { kind: 'remove'; path: string[] };

/** What changing the format means for the documents: adds, renames and removals. */
export function schemaChanges(before: SchemaField[], after: DraftField[]): SchemaChange[] {
  const changes: SchemaChange[] = [];
  const kept = new Set<string>();

  const walk = (fields: DraftField[], at: string[]) => {
    for (const f of fields) {
      const path = [...at, f.key];
      if (f.origin === null) {
        changes.push({
          kind: 'add',
          path,
          value: startValue(fromDraft([f])[0] ?? newField(f.key)),
        });
        continue;
      }
      kept.add(f.origin.join('\u0000'));
      if (f.origin.at(-1) !== f.key) changes.push({ kind: 'rename', path: f.origin, to: f.key });
      walk(f.fields, path);
    }
  };
  walk(after, []);

  const removed = (fields: SchemaField[], at: string[]) => {
    for (const f of fields) {
      const path = [...at, f.key];
      if (!kept.has(path.join('\u0000'))) changes.push({ kind: 'remove', path });
      else removed(f.fields, path);
    }
  };
  removed(before, []);
  return changes;
}

const has = (data: Record<string, unknown>, path: readonly string[]): boolean => {
  let node: unknown = data;
  for (const key of path) {
    if (!isRecord(node) || !(key in node)) return false;
    node = node[key];
  }
  return true;
};

/** Value at a path, or undefined. */
export function valueAt(data: Record<string, unknown>, path: readonly string[]): unknown {
  let node: unknown = data;
  for (const key of path) {
    if (!isRecord(node)) return undefined;
    node = node[key];
  }
  return node;
}

/** Moves a value from one name to another inside a plain copy of the properties. */
function simulate(data: Record<string, unknown>, edit: FrontmatterEdit) {
  if (edit.kind !== 'delete' && edit.kind !== 'rename') return;
  const parent = valueAt(data, edit.path.slice(0, -1));
  const key = edit.path.at(-1);
  if (!isRecord(parent) || key === undefined) return;
  if (edit.kind === 'rename') parent[edit.to] = parent[key];
  Reflect.deleteProperty(parent, key);
}

/**
 * The edits that bring one document along with a change of format: removals first, then renames
 * (deepest first, so paths in old names stay valid), then additions where still missing.
 */
export function editsFor(
  changes: SchemaChange[],
  data: Record<string, unknown>,
): FrontmatterEdit[] {
  const copy = structuredClone(data);
  const edits: FrontmatterEdit[] = [];
  const push = (edit: FrontmatterEdit) => {
    edits.push(edit);
    simulate(copy, edit);
  };
  for (const c of changes) {
    if (c.kind === 'remove' && has(copy, c.path)) push({ kind: 'delete', path: c.path });
  }
  const renames = changes
    .filter((c): c is Extract<SchemaChange, { kind: 'rename' }> => c.kind === 'rename')
    .sort((a, b) => b.path.length - a.path.length);
  for (const c of renames) {
    if (has(copy, c.path) && !has(copy, [...c.path.slice(0, -1), c.to])) {
      push({ kind: 'rename', path: c.path, to: c.to });
    }
  }
  for (const c of changes) {
    if (c.kind === 'add' && !has(copy, c.path)) {
      edits.push({ kind: 'set', path: c.path, value: c.value });
    }
  }
  return edits;
}
