import { Editor } from '@tiptap/core';
import { joinMarkdown, splitMarkdown } from '../../core/markdown/document.ts';
import { docText } from './doc-text';
import { markdownExtensions } from './extensions';

/**
 * What a file looks like after one pass through the editor without edits.
 * Used as the "unchanged" baseline, so opening a file never marks it as modified.
 */
export function normalizeMarkdown(source: string): string {
  const doc = splitMarkdown(source);
  const editor = new Editor({
    extensions: markdownExtensions(),
    content: doc.body,
    contentType: 'markdown',
  });
  try {
    return joinMarkdown(doc, editor.getMarkdown());
  } finally {
    editor.destroy();
  }
}

/** The document's plain text, exactly as the editor sees it (for comment anchors). */
export function markdownToText(source: string): string {
  const doc = splitMarkdown(source);
  const editor = new Editor({
    extensions: markdownExtensions(),
    content: doc.body,
    contentType: 'markdown',
  });
  try {
    return docText(editor.state.doc).text;
  } finally {
    editor.destroy();
  }
}
