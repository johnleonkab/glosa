import { describe, expect, it } from 'vitest';
import { joinMarkdown, splitMarkdown, tidyMarkdown } from './document.ts';

describe('splitMarkdown / joinMarkdown', () => {
  it('keeps YAML frontmatter verbatim', () => {
    const src = '---\ntitle: Hola\ntags: [a, b]\n---\n\n# Body\n';
    const doc = splitMarkdown(src);
    expect(doc.frontmatter).toBe('---\ntitle: Hola\ntags: [a, b]\n---\n\n');
    expect(doc.body).toBe('# Body\n');
    expect(joinMarkdown(doc, '# Body')).toBe(src);
  });

  it('keeps TOML frontmatter', () => {
    const doc = splitMarkdown('+++\ntitle = "x"\n+++\nText');
    expect(doc.frontmatter).toBe('+++\ntitle = "x"\n+++\n');
    expect(doc.body).toBe('Text');
  });

  it('does not mistake a horizontal rule for frontmatter', () => {
    expect(splitMarkdown('Intro\n\n---\n\nMore').frontmatter).toBeNull();
  });

  it('preserves CRLF line endings and the missing final newline', () => {
    const doc = splitMarkdown('a\r\n\r\nb');
    expect(doc.body).toBe('a\n\nb');
    expect(joinMarkdown(doc, 'a\n\nb')).toBe('a\r\n\r\nb');
  });
});

describe('tidyMarkdown', () => {
  it('collapses extra blank lines outside code fences only', () => {
    const md = 'a\n\n\n\nb\n\n```\nx\n\n\n\ny\n```\n\n\n';
    expect(tidyMarkdown(md)).toBe('a\n\nb\n\n```\nx\n\n\n\ny\n```');
  });
});
