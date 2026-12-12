// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { createAnchor, locateAnchor } from '../../core/comments/anchor.ts';
import { docText } from './doc-text';
import { markdownExtensions } from './extensions';
import { markdownToText } from './markdown';

describe('document text for comments', () => {
  it('flattens blocks and maps offsets back to editor positions', () => {
    const editor = new Editor({
      extensions: markdownExtensions(),
      content: '# Plan\n\nLa **fecha** de lanzamiento.\n\n- uno\n- dos',
      contentType: 'markdown',
    });
    const dt = docText(editor.state.doc);
    expect(dt.text).toBe('Plan\nLa fecha de lanzamiento.\nuno\ndos');

    const start = dt.text.indexOf('fecha de');
    const from = dt.posAt(start);
    const to = dt.posAt(start + 'fecha de'.length);
    expect(editor.state.doc.textBetween(from, to)).toBe('fecha de');
    expect(dt.offsetAt(from)).toBe(start);
    editor.destroy();
  });

  it('anchors created in the editor are found in the saved text', () => {
    const md = 'Intro.\n\nRevisar la *fecha* con Ana.\n';
    const text = markdownToText(md);
    const start = text.indexOf('fecha');
    const anchor = createAnchor(text, start, start + 5);
    expect(locateAnchor(markdownToText(`${md}\nMás texto.\n`), anchor)).not.toBeNull();
  });
});
