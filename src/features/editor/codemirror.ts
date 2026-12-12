import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';

/** Markdown source styled like a manuscript: serif text, marks in faint ink, headings set larger. */
const highlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.6em', fontWeight: '500' },
  { tag: tags.heading2, fontSize: '1.3em', fontWeight: '560' },
  { tag: tags.heading3, fontSize: '1.12em', fontWeight: '600' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: '600' },
  { tag: tags.strong, fontWeight: '650' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: 'var(--lapis)' },
  { tag: tags.url, color: 'var(--ink-faint)' },
  { tag: tags.quote, color: 'var(--ink-muted)', fontStyle: 'italic' },
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', fontSize: '0.88em' },
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
    color: 'var(--ink-faint)',
  },
  { tag: tags.list, color: 'var(--ink-faint)' },
]);

const theme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'transparent',
    color: 'var(--ink)',
    fontFamily: 'var(--font-serif)',
    fontSize: 'var(--text-body)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: 'var(--text-body--line-height)',
    padding: '2.5rem 0 40vh',
  },
  '.cm-content': {
    maxWidth: '68ch',
    margin: '0 auto',
    padding: '0 1.5rem',
    caretColor: 'var(--rubric)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--rubric)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--rubric-wash) !important',
  },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-gutters': { display: 'none' },
});

export function createEditorState(params: {
  doc: string;
  label: string;
  onChange: (text: string) => void;
}): EditorState {
  const extensions: Extension[] = [
    history(),
    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
    markdown(),
    syntaxHighlighting(highlight),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': params.label, spellcheck: 'true' }),
    theme,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) params.onChange(update.state.doc.toString());
    }),
  ];
  return EditorState.create({ doc: params.doc, extensions });
}
