import { describe, expect, it } from 'vitest';
import { createAnchor, locateAnchor } from './anchor.ts';
import {
  buildIssueBody,
  buildIssueTitle,
  mentionsIn,
  parseIssueBody,
  withPath,
  type ThreadMeta,
} from './format.ts';

describe('anchors', () => {
  const text = 'La fecha de lanzamiento es en marzo. Revisar la fecha de lanzamiento con Ana.';

  it('finds the quote again after edits elsewhere', () => {
    const start = text.lastIndexOf('fecha de lanzamiento');
    const anchor = createAnchor(text, start, start + 'fecha de lanzamiento'.length);
    const edited = `Nota inicial.\n${text}`;
    const range = locateAnchor(edited, anchor);
    expect(range).not.toBeNull();
    // The second occurrence wins thanks to its context.
    expect(range?.start).toBe(edited.lastIndexOf('fecha de lanzamiento'));
  });

  it('returns null when the quoted text is gone', () => {
    const anchor = createAnchor(text, 3, 8);
    expect(locateAnchor('Otro texto distinto', anchor)).toBeNull();
  });
});

describe('issue format', () => {
  const meta: ThreadMeta = {
    v: 1,
    path: 'docs/plan.md',
    commit: 'abc123',
    quote: { exact: 'fecha -- de lanzamiento', prefix: 'la ', suffix: ' es' },
  };

  it('round-trips meta and text, even with "--" in the quote', () => {
    const body = buildIssueBody({
      meta,
      text: '@ana ¿sigue siendo marzo?\n\nGracias',
      link: { label: 'Abrir en Glosa', url: 'https://g.example/o/r/docs/plan.md' },
    });
    expect(body).not.toMatch(/glosa:comment [^>]*--[^>]*-->/);
    expect(body).toContain('> fecha -- de lanzamiento');
    expect(parseIssueBody(body)).toEqual({ meta, text: '@ana ¿sigue siendo marzo?\n\nGracias' });
  });

  it('handles comments about the whole document', () => {
    const body = buildIssueBody({ meta: { ...meta, quote: null }, text: 'General' });
    expect(parseIssueBody(body)?.text).toBe('General');
  });

  it('ignores issues not written by Glosa', () => {
    expect(parseIssueBody('A normal bug report')).toBeNull();
  });

  it('rewrites the path after a rename', () => {
    const body = buildIssueBody({ meta, text: 'x' });
    expect(parseIssueBody(withPath(body, 'notes/plan.md'))?.meta.path).toBe('notes/plan.md');
  });

  it('builds short, readable titles', () => {
    expect(buildIssueTitle('Comentario en', { ...meta, quote: null })).toBe(
      'Comentario en docs/plan.md',
    );
    expect(buildIssueTitle('Comentario en', meta)).toBe(
      'Comentario en docs/plan.md: «fecha -- de lanzamiento»',
    );
  });

  it('finds mentions', () => {
    expect(mentionsIn('Hola @ana y @bob-2, cc @ana. mail a@b.com')).toEqual(['ana', 'bob-2']);
  });
});
