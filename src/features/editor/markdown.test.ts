// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { normalizeMarkdown } from './markdown';

/** Markdown that must come back from the editor exactly as it went in. */
const lossless: Record<string, string> = {
  headings: '# One\n\n## Two\n\n###### Six\n',
  inline: 'Some **bold**, *italic*, ~~struck~~ and `code` with a [link](https://example.com).\n',
  linkTitle: '[x](https://e.com "Title")\n',
  autolink: 'Visit https://example.com today\n',
  lists: '- one\n- two\n  - nested\n\n1. first\n2. second\n',
  tasks: '- [ ] todo\n- [x] done\n',
  quote: '> A quote\n',
  code: '```ts\nconst a = 1;\n\n\n\nconst b = 2;\n```\n',
  mermaid: '```mermaid\ngraph TD\n  A[Start] --> B{Ok?}\n  B -- yes --> C\n```\n',
  image: '![Cover](https://example.com/cover.png "t")\n',
  hr: 'Before\n\n---\n\nAfter\n',
  hardBreak: 'line one  \nline two\n',
  escapes: 'Not \\*emphasis\\* and 2 \\* 3\n',
  htmlBlock: 'Before\n\n<div align="center">Hi <b>there</b></div>\n\nAfter\n',
  htmlComment: 'Text\n\n<!-- keep me -->\n\nMore\n',
  details: '<details>\n<summary>More</summary>\n\nHidden **text**\n\n</details>\n',
  inlineHtml: 'Press <kbd>Ctrl</kbd> + <kbd>C</kbd> now<br>\n',
  footnotes:
    'Text[^1] and more[^note].\n\n[^1]: First note.\n[^note]: Second note\n  continues here.\n',
  frontmatter: '---\ntitle: Hola\n---\n\n# Body\n',
  crlf: '# Title\r\n\r\nText\r\n',
  noFinalNewline: '# Title\n\nText',
  empty: '',
};

describe('markdown fidelity', () => {
  for (const [name, md] of Object.entries(lossless)) {
    it(`keeps ${name} unchanged`, () => {
      expect(normalizeMarkdown(md)).toBe(md);
    });
  }

  it('normalizes table spacing once, then is stable', () => {
    const once = normalizeMarkdown('| A | B |\n| --- | --- |\n| 1 | 2 |\n');
    expect(once).toContain('| A');
    expect(normalizeMarkdown(once)).toBe(once);
  });

  it('only rewrites style, never meaning, for alternative syntax', () => {
    expect(normalizeMarkdown('_a_ and __b__\n')).toBe('*a* and **b**\n');
    expect(normalizeMarkdown('* a\n* b\n')).toBe('- a\n- b\n');
    expect(normalizeMarkdown('Title\n=====\n')).toBe('# Title\n');
  });
});
