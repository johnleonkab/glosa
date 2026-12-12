import { Node, mergeAttributes } from '@tiptap/core';
import Link from '@tiptap/extension-link';

/*
 * Extensions that keep Markdown the visual editor can't edit, byte for byte.
 * They show up as small read-only chips, so nothing is ever silently dropped.
 * Raw HTML is always shown as text (never parsed into the page), so it can't run scripts.
 */

interface RawToken {
  raw?: string;
  block?: boolean;
  label?: string;
}

const stringAttr = (name: string) => ({
  default: '',
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? '',
  renderHTML: (attrs: Record<string, unknown>) => ({
    [`data-${name}`]: typeof attrs[name] === 'string' ? attrs[name] : '',
  }),
});

const attrText = (attrs: Record<string, unknown> | undefined, name: string): string => {
  const value = attrs?.[name];
  return typeof value === 'string' ? value : '';
};

/** A block of raw HTML (`<div align="center">…</div>`, `<details>`, comments…). */
export const RawHtmlBlock = Node.create({
  name: 'rawHtmlBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return { html: stringAttr('html') };
  },
  parseHTML() {
    return [{ tag: 'pre[data-raw-html-block]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'pre',
      mergeAttributes(HTMLAttributes, { 'data-raw-html-block': '', class: 'glosa-raw-block' }),
      attrText(node.attrs, 'html'),
    ];
  },

  markdownTokenName: 'html',
  parseMarkdown: (token: RawToken, helpers) =>
    token.block && token.raw?.trim()
      ? helpers.createNode('rawHtmlBlock', { html: token.raw.replace(/\s+$/, '') })
      : [],
  renderMarkdown: (node) => attrText(node.attrs, 'html'),
});

/** One inline HTML tag or comment (`<kbd>`, `</kbd>`, `<br>`, `<!-- x -->`). */
const INLINE_HTML = /^(?:<!--[\s\S]*?-->|<\/?[A-Za-z][\w-]*(?:\s+[^<>]*?)?\s*\/?>)/;

export const RawHtmlInline = Node.create({
  name: 'rawHtmlInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { html: stringAttr('html') };
  },
  parseHTML() {
    return [{ tag: 'code[data-raw-html-inline]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'code',
      mergeAttributes(HTMLAttributes, { 'data-raw-html-inline': '', class: 'glosa-raw-inline' }),
      attrText(node.attrs, 'html'),
    ];
  },

  markdownTokenName: 'rawHtmlInline',
  markdownTokenizer: {
    name: 'rawHtmlInline',
    level: 'inline',
    start: (src: string) => src.indexOf('<'),
    tokenize: (src: string) => {
      const match = INLINE_HTML.exec(src);
      return match ? { type: 'rawHtmlInline', raw: match[0] } : undefined;
    },
  },
  parseMarkdown: (token: RawToken, helpers) =>
    helpers.createNode('rawHtmlInline', { html: token.raw ?? '' }),
  renderMarkdown: (node) => attrText(node.attrs, 'html'),
});

/** Footnote reference: `[^1]`. */
export const FootnoteReference = Node.create({
  name: 'footnoteReference',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { label: stringAttr('label') };
  },
  parseHTML() {
    return [{ tag: 'sup[data-footnote-ref]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'sup',
      mergeAttributes(HTMLAttributes, { 'data-footnote-ref': '', class: 'glosa-footnote-ref' }),
      attrText(node.attrs, 'label'),
    ];
  },

  markdownTokenName: 'footnoteReference',
  markdownTokenizer: {
    name: 'footnoteReference',
    level: 'inline',
    start: (src: string) => src.indexOf('[^'),
    tokenize: (src: string) => {
      const match = /^\[\^([^\]\s]+)\](?!:)/.exec(src);
      return match ? { type: 'footnoteReference', raw: match[0], label: match[1] } : undefined;
    },
  },
  parseMarkdown: (token: RawToken, helpers) =>
    helpers.createNode('footnoteReference', { label: token.label ?? '' }),
  renderMarkdown: (node) => `[^${attrText(node.attrs, 'label')}]`,
});

/** Footnote definitions (`[^1]: Text` plus indented continuation lines). Kept verbatim. */
export const FootnoteDefinition = Node.create({
  name: 'footnoteDefinition',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return { raw: stringAttr('raw') };
  },
  parseHTML() {
    return [{ tag: 'p[data-footnote-def]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'p',
      mergeAttributes(HTMLAttributes, { 'data-footnote-def': '', class: 'glosa-footnote-def' }),
      attrText(node.attrs, 'raw'),
    ];
  },

  markdownTokenName: 'footnoteDefinition',
  markdownTokenizer: {
    name: 'footnoteDefinition',
    level: 'block',
    start: (src: string) => /(?:^|\n)\[\^[^\]\s]+\]:/.exec(src)?.index ?? -1,
    tokenize: (src: string) => {
      // Consecutive definitions form one block, so no blank lines are added between them.
      const match = /^(?:\[\^([^\]\s]+)\]:[^\n]*(?:\n(?: {2,}|\t)[^\n]*)*(?:\n|$))+/.exec(src);
      return match ? { type: 'footnoteDefinition', raw: match[0], label: match[1] } : undefined;
    },
  },
  parseMarkdown: (token: RawToken, helpers) =>
    helpers.createNode('footnoteDefinition', { raw: (token.raw ?? '').replace(/\s+$/, '') }),
  renderMarkdown: (node) => attrText(node.attrs, 'raw'),
});

/** Links whose text is the URL itself are written back as bare URLs (GFM autolinks). */
export const MarkdownLink = Link.extend({
  renderMarkdown: (node, h, ctx) => {
    const href = attrText(node.attrs, 'href');
    const title = attrText(node.attrs, 'title');
    const text = h.renderChildren(node);
    // Marks are rendered around a placeholder; the real link text arrives in meta.markText.
    const markText: unknown = ctx.meta?.markText;
    const bare =
      typeof markText === 'string' &&
      (markText === href || `mailto:${markText}` === href) &&
      /^(https?:|mailto:)/.test(href);
    if (!title && bare) return text;
    return title ? `[${text}](${href} "${title}")` : `[${text}](${href})`;
  },
});
