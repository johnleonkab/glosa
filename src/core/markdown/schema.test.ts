import { describe, expect, it } from 'vitest';
import {
  editsFor,
  fillMissing,
  formatFor,
  formatTarget,
  governs,
  isFormatFile,
  inferSchema,
  newField,
  parseSchema,
  schemaChanges,
  stringifySchema,
  toDraft,
  validate,
  type PropertiesSchema,
} from './schema.ts';

const text = `
$schema: https://json-schema.org/draft/2020-12/schema
type: object
properties:
  title: { type: string, minLength: 1, title: Título }
  status: { type: [string, 'null'], enum: [draft, done, null], default: draft }
  date: { type: string, format: date }
  tags: { type: array, items: { type: string } }
  author:
    type: object
    properties:
      name: { type: [string, 'null'] }
    x-custom: kept
required: [title, status, date, tags, author]
additionalProperties: false
x-glosa: { exclude: [index.md] }
`;

const read = () => {
  const r = parseSchema(text);
  if (r.status !== 'ok') throw new Error(r.message);
  return r.schema;
};

describe('parseSchema', () => {
  it('reads types, options, defaults and nesting', () => {
    const schema = read();
    expect(schema.exclude).toEqual(['index.md']);
    expect(schema.fields.map((f) => [f.key, f.type, f.required])).toEqual([
      ['title', 'text', true],
      ['status', 'text', false],
      ['date', 'date', true],
      ['tags', 'list', true],
      ['author', 'group', true],
    ]);
    expect(schema.fields[1]?.options).toEqual(['draft', 'done']);
    expect(schema.fields[1]?.default).toBe('draft');
    expect(schema.fields[4]?.fields[0]?.key).toBe('name');
    expect(schema.fields[4]?.extra).toEqual({ 'x-custom': 'kept' });
  });

  it('round-trips through stringify', () => {
    const schema = read();
    const again = parseSchema(stringifySchema(schema));
    expect(again).toEqual({ status: 'ok', schema });
  });

  it('rejects what is not a format', () => {
    expect(parseSchema('a: [').status).toBe('invalid');
    expect(parseSchema('type: array').status).toBe('invalid');
  });
});

describe('governs', () => {
  it('leaves README.md and excluded files out', () => {
    const schema = read();
    expect(governs(schema, 'posts/properties.glosa.yaml', 'posts/a.md')).toBe(true);
    expect(governs(schema, 'posts/properties.glosa.yaml', 'posts/README.md')).toBe(false);
    expect(governs(schema, 'posts/properties.glosa.yaml', 'posts/index.md')).toBe(false);
  });

  it('reads exclusions relative to a named format', () => {
    const schema = { ...read(), exclude: ['login/intent.md'] };
    const format = 'changes/intent.properties.glosa.yaml';
    expect(governs(schema, format, 'changes/pagos/intent.md')).toBe(true);
    expect(governs(schema, format, 'changes/login/intent.md')).toBe(false);
  });
});

describe('formatFor', () => {
  const files = new Set([
    'changes/intent.properties.glosa.yaml',
    'changes/spec.properties.glosa.yaml',
    'changes/special/intent.properties.glosa.yaml',
    'changes/login/properties.glosa.yaml',
    'posts/properties.glosa.yaml',
  ]);
  const near = (path: string) => formatFor(path, (p) => files.has(p));

  it('finds named formats at any depth, nearest first', () => {
    expect(near('changes/pagos/intent.md')).toBe('changes/intent.properties.glosa.yaml');
    expect(near('changes/a/b/c/spec.md')).toBe('changes/spec.properties.glosa.yaml');
    expect(near('changes/special/x/intent.md')).toBe(
      'changes/special/intent.properties.glosa.yaml',
    );
    expect(near('changes/pagos/notes.md')).toBeNull();
  });

  it('uses a folder-wide format only for its own folder, and before named ones above', () => {
    expect(near('posts/a.md')).toBe('posts/properties.glosa.yaml');
    expect(near('posts/assets/a.md')).toBeNull();
    expect(near('changes/login/intent.md')).toBe('changes/login/properties.glosa.yaml');
  });

  it('knows format files and what they are for', () => {
    expect(isFormatFile('changes/intent.properties.glosa.yaml')).toBe(true);
    expect(isFormatFile('posts/properties.glosa.yaml')).toBe(true);
    expect(isFormatFile('posts/notes.yaml')).toBe(false);
    expect(formatTarget('changes/intent.properties.glosa.yaml')).toBe('intent');
    expect(formatTarget('posts/properties.glosa.yaml')).toBeNull();
  });
});

describe('validate', () => {
  it('finds missing, extra, empty, wrong and unknown values', () => {
    const schema = read();
    const issues = validate(schema, {
      title: '',
      status: 'maybe',
      date: 'yesterday',
      extra: 1,
      author: { name: null, nick: 'x' },
    });
    expect(issues).toEqual([
      { path: ['title'], kind: 'empty' },
      { path: ['status'], kind: 'option' },
      { path: ['date'], kind: 'type' },
      { path: ['tags'], kind: 'missing' },
      { path: ['author', 'nick'], kind: 'extra' },
      { path: ['extra'], kind: 'extra' },
    ]);
  });

  it('is happy with a document that follows the format', () => {
    expect(
      validate(read(), {
        title: 'T',
        status: null,
        date: '2024-01-01',
        tags: ['a'],
        author: { name: 'Ana' },
      }),
    ).toEqual([]);
  });

  it('fills what is missing with defaults', () => {
    expect(fillMissing(read(), { title: 'T', date: '2024-01-01', tags: ['a'] })).toEqual([
      { kind: 'set', path: ['status'], value: 'draft' },
      { kind: 'set', path: ['author'], value: { name: null } },
    ]);
  });
});

describe('inferSchema', () => {
  it('builds a format from the properties documents use', () => {
    const schema: PropertiesSchema = inferSchema([
      { title: 'A', date: '2024-01-01', tags: ['x'] },
      { title: 'B', draft: true, author: { name: 'Ana' } },
    ]);
    expect(schema.fields.map((f) => [f.key, f.type])).toEqual([
      ['title', 'text'],
      ['date', 'date'],
      ['tags', 'list'],
      ['draft', 'boolean'],
      ['author', 'group'],
    ]);
    expect(schema.fields[4]?.fields.map((f) => f.key)).toEqual(['name']);
  });
});

describe('schemaChanges and editsFor', () => {
  it('turns format edits into document edits', () => {
    const before = read().fields;
    const draft = toDraft(before);
    const [title, status, , tags, author] = draft;
    if (!title || !status || !tags || !author) throw new Error('fields');
    title.key = 'name';
    const authorName = author.fields[0];
    if (!authorName) throw new Error('fields');
    authorName.key = 'fullName';
    const after = [
      title,
      status,
      tags,
      author,
      { ...newField('summary'), origin: null, fields: [] },
    ];
    const changes = schemaChanges(before, after);
    expect(changes).toEqual([
      { kind: 'rename', path: ['title'], to: 'name' },
      { kind: 'rename', path: ['author', 'name'], to: 'fullName' },
      { kind: 'add', path: ['summary'], value: null },
      { kind: 'remove', path: ['date'] },
    ]);
    expect(
      editsFor(changes, { title: 'T', date: '2024-01-01', author: { name: 'Ana' }, summary: 'S' }),
    ).toEqual([
      { kind: 'delete', path: ['date'] },
      { kind: 'rename', path: ['author', 'name'], to: 'fullName' },
      { kind: 'rename', path: ['title'], to: 'name' },
    ]);
  });
});
