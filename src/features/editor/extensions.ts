import type { AnyExtension } from '@tiptap/core';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { CommentHighlights } from './comment-highlights';
import { RepoImage } from './image';
import { MermaidCodeBlock, type MermaidLabels } from './mermaid';
import {
  FootnoteDefinition,
  FootnoteReference,
  MarkdownLink,
  RawHtmlBlock,
  RawHtmlInline,
} from './preserve';

/**
 * Everything CommonMark + GitHub Flavored Markdown can express. HTML-only formatting
 * (underline) is disabled so every edit survives as Markdown, and anything the editor can't
 * edit (raw HTML, footnotes) is preserved verbatim by the extensions in ./preserve.
 */
export interface EditorExtensionOptions {
  placeholder?: string;
  /** Resolves images stored in the repository (relative paths). */
  resolveImage?: (src: string) => Promise<string | null>;
  missingImageLabel?: string;
  /** Texts for the diagram/code switch on ```mermaid blocks. */
  mermaidLabels?: MermaidLabels;
}

export function markdownExtensions(options: EditorExtensionOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false,
      link: false,
      codeBlock: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
    }),
    MarkdownLink.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      HTMLAttributes: { rel: 'noreferrer', target: '_blank' },
    }),
    MermaidCodeBlock.configure({ labels: options.mermaidLabels ?? null }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    RepoImage.configure({
      inline: false,
      resolveSrc: options.resolveImage ?? null,
      missingLabel: options.missingImageLabel ?? '',
    }),
    RawHtmlBlock,
    RawHtmlInline,
    FootnoteReference,
    FootnoteDefinition,
    CommentHighlights,
    Placeholder.configure({ placeholder: options.placeholder ?? '' }),
    Markdown.configure({ markedOptions: { gfm: true } }),
  ];
}
