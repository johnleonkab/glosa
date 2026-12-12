import { describe, expect, it } from 'vitest';
import { documentPreview } from './preview.ts';

describe('documentPreview', () => {
  it('takes the first heading as title and the first prose lines', () => {
    const md = [
      '---',
      'title: ignored',
      '---',
      '# Plan de **lanzamiento**',
      '',
      '<p align="center"><img src="logo.png"></p>',
      '[![build](https://x/badge.svg)](https://x)',
      '',
      'Un [documento](https://e.com) con `código` y *énfasis*.',
      '',
      '```js',
      'const secret = 1;',
      '```',
      '',
      '- [ ] Primera tarea',
      '> Una cita',
    ].join('\n');
    expect(documentPreview(md)).toEqual({
      title: 'Plan de lanzamiento',
      lines: ['Un documento con código y énfasis.', 'Primera tarea', 'Una cita'],
    });
  });

  it('works without a title and stops at the line limit', () => {
    expect(documentPreview('a\n\nb\n\nc\n\nd\n\ne', 3)).toEqual({
      title: null,
      lines: ['a', 'b', 'c'],
    });
  });

  it('handles empty documents', () => {
    expect(documentPreview('')).toEqual({ title: null, lines: [] });
  });
});
