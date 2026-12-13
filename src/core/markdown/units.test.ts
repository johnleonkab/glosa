import { describe, expect, it } from 'vitest';
import { splitUnits } from './units.ts';

describe('splitUnits', () => {
  const doc = [
    '# Title',
    '',
    'A paragraph wrapped',
    'over two lines.',
    '',
    '- one',
    '  continued',
    '- two',
    '  - nested',
    '',
    '| a | b |',
    '| - | - |',
    '',
    '```js',
    'const x = 1;',
    '',
    'const y = 2;',
    '```',
    'After code.',
    '> quote',
    '---',
    '',
  ].join('\n');

  it('keeps the exact text', () => {
    expect(splitUnits(doc).join('\n')).toBe(doc);
  });

  it('splits into paragraphs, items, rows and code blocks', () => {
    expect(splitUnits(doc)).toEqual([
      '# Title',
      '',
      'A paragraph wrapped\nover two lines.',
      '',
      '- one\n  continued',
      '- two',
      '  - nested',
      '',
      '| a | b |',
      '| - | - |',
      '',
      '```js\nconst x = 1;\n\nconst y = 2;\n```',
      'After code.',
      '> quote',
      '---',
      '',
    ]);
  });
});

describe('splitUnits with frontmatter', () => {
  it('keeps each property on its own', () => {
    const doc = '---\ntitle: A\ntags: [x]\n---\n\nBody\ntext.\n';
    expect(splitUnits(doc)).toEqual(['---', 'title: A', 'tags: [x]', '---', '', 'Body\ntext.', '']);
    expect(splitUnits(doc).join('\n')).toBe(doc);
  });
});
