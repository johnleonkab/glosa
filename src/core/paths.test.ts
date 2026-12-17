import { describe, expect, it } from 'vitest';
import {
  assetFileName,
  canMoveInto,
  checkName,
  isRepoRelative,
  joinPath,
  relativeFromDocument,
  resolveFromDocument,
  titleFromFileName,
  withMarkdownExtension,
} from './paths.ts';

describe('paths', () => {
  it('joins and normalizes without escaping the root', () => {
    expect(joinPath('docs/a', '../b', './c.md')).toBe('docs/b/c.md');
    expect(joinPath('a', '../../../etc')).toBe('etc');
  });

  it('tells repo paths from URLs', () => {
    expect(isRepoRelative('assets/a.png')).toBe(true);
    expect(isRepoRelative('../a.png')).toBe(true);
    for (const src of [
      'https://x.com/a.png',
      'data:image/png;base64,x',
      '//cdn/a.png',
      '/abs.png',
      '#x',
    ]) {
      expect(isRepoRelative(src)).toBe(false);
    }
  });

  it('resolves and writes paths relative to the document', () => {
    expect(resolveFromDocument('docs/plan.md', 'assets/my%20photo.png')).toBe(
      'docs/assets/my photo.png',
    );
    expect(resolveFromDocument('README.md', './img/a.png?raw=true')).toBe('img/a.png');
    expect(relativeFromDocument('docs/plan.md', 'docs/assets/a b.png')).toBe('assets/a%20b.png');
    expect(relativeFromDocument('docs/x/plan.md', 'img/a.png')).toBe('../../img/a.png');
    expect(relativeFromDocument('plan.md', 'assets/a.png')).toBe('assets/a.png');
  });

  it('checks names typed by people', () => {
    expect(checkName('Notas de reunión')).toBeNull();
    expect(checkName('  ')).toBe('empty');
    expect(checkName('a/b')).toBe('slash');
    expect(checkName('..')).toBe('reserved');
    expect(checkName('.hidden')).toBe('dot');
  });

  it('names new documents and assets', () => {
    expect(withMarkdownExtension('Plan Q1')).toBe('Plan Q1.md');
    expect(withMarkdownExtension('notes.MD')).toBe('notes.MD');
    expect(titleFromFileName('docs/plan-de_lanzamiento.md')).toBe('plan de lanzamiento');
    expect(assetFileName('Mi Fotó (1).PNG', 1000)).toBe('mi-foto-1-rs.png');
    expect(assetFileName('¿¿??.png', 1000)).toBe('imagen-rs.png');
  });
});

describe('canMoveInto', () => {
  it('allows other folders, not the same one or a folder inside itself', () => {
    expect(canMoveInto('a/b.md', false, 'c')).toBe(true);
    expect(canMoveInto('a/b.md', false, '')).toBe(true);
    expect(canMoveInto('a/b.md', false, 'a')).toBe(false);
    expect(canMoveInto('a', true, 'a/x')).toBe(false);
    expect(canMoveInto('a', true, 'a')).toBe(false);
    expect(canMoveInto('a', true, 'ab')).toBe(true);
    expect(canMoveInto('top.md', false, '')).toBe(false);
  });
});
