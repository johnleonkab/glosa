import type { AnyExtension } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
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
export function markdownExtensions(options: { placeholder?: string } = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false,
      link: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
    }),
    MarkdownLink.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      HTMLAttributes: { rel: 'noreferrer', target: '_blank' },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    Image.configure({ inline: false }),
    RawHtmlBlock,
    RawHtmlInline,
    FootnoteReference,
    FootnoteDefinition,
    Placeholder.configure({ placeholder: options.placeholder ?? '' }),
    Markdown.configure({ markedOptions: { gfm: true } }),
  ];
}
