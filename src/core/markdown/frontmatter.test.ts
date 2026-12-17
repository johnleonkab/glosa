import { describe, expect, it } from 'vitest';
import { editFrontmatter, FrontmatterError } from './frontmatter.ts';

const fm =
  '---\n# about this post\ntitle: "Hola" # greeting\ndate: 2024-01-01\nauthor:\n  name: Ana\n---\n\n';

describe('editFrontmatter', () => {
  it('changes only what is edited, keeping comments, quotes and order', () => {
    expect(editFrontmatter(fm, [{ kind: 'set', path: ['date'], value: '2024-02-02' }])).toBe(
      '---\n# about this post\ntitle: "Hola" # greeting\ndate: 2024-02-02\nauthor:\n  name: Ana\n---\n\n',
    );
  });

  it('renames in place and edits nested properties', () => {
    expect(
      editFrontmatter(fm, [
        { kind: 'rename', path: ['date'], to: 'fecha' },
        { kind: 'set', path: ['author', 'email'], value: null },
        { kind: 'delete', path: ['author', 'name'] },
      ]),
    ).toBe(
      '---\n# about this post\ntitle: "Hola" # greeting\nfecha: 2024-01-01\nauthor:\n  email:\n---\n\n',
    );
  });

  it('creates and removes the block', () => {
    expect(editFrontmatter(null, [{ kind: 'set', path: ['title'], value: 'X' }])).toBe(
      '---\ntitle: X\n---\n\n',
    );
    expect(
      editFrontmatter('---\ntitle: X\n---\n', [{ kind: 'delete', path: ['title'] }]),
    ).toBeNull();
  });

  it('quotes text that would read as another kind', () => {
    expect(editFrontmatter(null, [{ kind: 'set', path: ['n'], value: '123' }])).toBe(
      '---\nn: "123"\n---\n\n',
    );
  });

  it('keeps Windows line endings', () => {
    expect(
      editFrontmatter('---\r\na: 1\r\n---\r\n', [{ kind: 'set', path: ['b'], value: true }]),
    ).toBe('---\r\na: 1\r\nb: true\r\n---\r\n');
  });

  it('refuses YAML it cannot edit safely', () => {
    expect(() => editFrontmatter('---\na: [\n---\n', [])).toThrow(FrontmatterError);
    expect(() => editFrontmatter('+++\na = 1\n+++\n', [])).toThrow(FrontmatterError);
    expect(() =>
      editFrontmatter('---\na: 1\nb: 2\n---\n', [{ kind: 'rename', path: ['a'], to: 'b' }]),
    ).toThrow(FrontmatterError);
  });
});

describe('editFrontmatter replace', () => {
  it('repairs YAML that does not parse', () => {
    expect(editFrontmatter('---\na: [\n---\n\n', [{ kind: 'replace', yaml: 'a: [1]\n' }])).toBe(
      '---\na: [1]\n---\n\n',
    );
  });
});

describe('untouched lines', () => {
  it('keeps inline lists as they were written', () => {
    const fm = '---\ntags: [ux, web]\nowner: Ana\n---\n';
    expect(editFrontmatter(fm, [{ kind: 'set', path: ['owner'], value: 'Marta' }])).toBe(
      '---\ntags: [ux, web]\nowner: Marta\n---\n',
    );
  });
});
