import { describe, expect, it } from 'vitest';
import { readFrontmatterProperties } from './properties.ts';

describe('readFrontmatterProperties', () => {
  it('reads name: value pairs with their types', () => {
    const result = readFrontmatterProperties(
      [
        '---',
        'title: Plan de lanzamiento',
        'draft: false',
        'order: 3',
        'date: 2026-12-12',
        'updated: 2026-12-12T10:30:00Z',
        'link: https://example.com/doc',
        'tags: [producto, q1]',
        'empty:',
        '---',
        '',
      ].join('\n'),
    );
    expect(result).toMatchObject({
      status: 'ok',
      properties: [
        { key: 'title', value: { kind: 'text', value: 'Plan de lanzamiento' } },
        { key: 'draft', value: { kind: 'boolean', value: false } },
        { key: 'order', value: { kind: 'number', value: 3 } },
        { key: 'date', value: { kind: 'date', value: '2026-12-12', hasTime: false } },
        { key: 'updated', value: { kind: 'date', value: '2026-12-12T10:30:00Z', hasTime: true } },
        { key: 'link', value: { kind: 'url', value: 'https://example.com/doc' } },
        {
          key: 'tags',
          value: {
            kind: 'list',
            items: [
              { kind: 'text', value: 'producto' },
              { kind: 'text', value: 'q1' },
            ],
          },
        },
        { key: 'empty', value: { kind: 'empty' } },
      ],
    });
  });

  it('reads nested objects', () => {
    const result = readFrontmatterProperties('---\nauthor:\n  name: Ana\n  role: PM\n---\n');
    expect(result).toMatchObject({
      status: 'ok',
      properties: [
        {
          key: 'author',
          value: {
            kind: 'object',
            entries: [
              { key: 'name', value: { kind: 'text', value: 'Ana' } },
              { key: 'role', value: { kind: 'text', value: 'PM' } },
            ],
          },
        },
      ],
    });
  });

  it('keeps YAML 1.2 meaning: "no" is text, not false', () => {
    const result = readFrontmatterProperties('---\ncountry: no\n---\n');
    expect(result).toMatchObject({ properties: [{ value: { kind: 'text', value: 'no' } }] });
  });

  it('reports invalid YAML instead of guessing', () => {
    expect(readFrontmatterProperties('---\ntitle: [unclosed\n---\n').status).toBe('invalid');
    expect(readFrontmatterProperties('---\n- just\n- a list\n---\n').status).toBe('invalid');
  });

  it('refuses alias bombs', () => {
    const bomb = [
      '---',
      'a: &a [x, x, x, x, x, x, x, x, x]',
      'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a]',
      'c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b]',
      'd: [*c, *c, *c, *c, *c, *c, *c, *c, *c]',
      '---',
    ].join('\n');
    expect(readFrontmatterProperties(bomb).status).toBe('invalid');
  });

  it('does not parse TOML', () => {
    expect(readFrontmatterProperties('+++\ntitle = "x"\n+++\n')).toEqual({ status: 'unsupported' });
  });
});
