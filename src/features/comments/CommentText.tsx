import { Lexer, type Token, type Tokens } from 'marked';
import { Fragment, type ReactNode } from 'react';

/**
 * Comment text as GitHub shows it: Markdown (bold, lists, code, links, quotes, tables…), with
 * @mentions highlighted. Built as React elements from the parsed tokens, never as HTML: raw HTML
 * in a comment (e.g. Claude's <details> blocks) is reduced to its text.
 */
export function CommentText({ text, className = '' }: { text: string; className?: string }) {
  const tokens = new Lexer({ gfm: true, breaks: true }).lex(text);
  return (
    <div className={`space-y-2 break-words [&_li>p]:inline ${className}`}>{blocks(tokens)}</div>
  );
}

const MENTION = /(@[A-Za-z\d](?:[A-Za-z\d-]{0,38}(?:\[bot\])?))/g;

/** Plain text with @mentions picked out. */
function withMentions(text: string): ReactNode {
  const parts = text.split(MENTION);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="font-medium text-lapis">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** What raw HTML says, without its tags. */
const stripTags = (html: string) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

const SAFE_URL = /^(https?:|mailto:)/i;

function inline(tokens: Token[] | undefined): ReactNode {
  return (tokens ?? []).map((token, i) => <Fragment key={i}>{inlineToken(token)}</Fragment>);
}

function inlineToken(token: Token): ReactNode {
  switch (token.type) {
    case 'strong':
      return <strong className="font-semibold">{inline((token as Tokens.Strong).tokens)}</strong>;
    case 'em':
      return <em>{inline((token as Tokens.Em).tokens)}</em>;
    case 'del':
      return <del>{inline((token as Tokens.Del).tokens)}</del>;
    case 'codespan':
      return (
        <code className="rounded-sm bg-paper-sunken px-1 font-mono text-[0.85em]">
          {(token as Tokens.Codespan).text}
        </code>
      );
    case 'br':
      return <br />;
    case 'link': {
      const link = token as Tokens.Link;
      if (!SAFE_URL.test(link.href)) return inline(link.tokens);
      return (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer"
          className="text-lapis underline underline-offset-2"
        >
          {inline(link.tokens)}
        </a>
      );
    }
    case 'image': {
      const image = token as Tokens.Image;
      const label = image.text || image.href;
      return SAFE_URL.test(image.href) ? (
        <a
          href={image.href}
          target="_blank"
          rel="noreferrer"
          className="text-lapis underline underline-offset-2"
        >
          {label}
        </a>
      ) : (
        label
      );
    }
    case 'html':
      return withMentions(stripTags((token as Tokens.HTML).text));
    case 'text': {
      const t = token as Tokens.Text;
      return t.tokens ? inline(t.tokens) : withMentions(t.text);
    }
    case 'escape':
      return (token as Tokens.Escape).text;
    default:
      return 'raw' in token && typeof token.raw === 'string' ? withMentions(token.raw) : null;
  }
}

function blocks(tokens: Token[]): ReactNode {
  return tokens.map((token, i) => <Fragment key={i}>{block(token)}</Fragment>);
}

function block(token: Token): ReactNode {
  switch (token.type) {
    case 'space':
      return null;
    case 'paragraph':
      return <p>{inline((token as Tokens.Paragraph).tokens)}</p>;
    case 'heading':
      return <p className="font-semibold">{inline((token as Tokens.Heading).tokens)}</p>;
    case 'blockquote':
      return (
        <blockquote className="space-y-2 border-l-2 border-rule-strong pl-2 text-ink-muted">
          {blocks((token as Tokens.Blockquote).tokens)}
        </blockquote>
      );
    case 'code':
      return (
        <pre className="overflow-x-auto rounded-sm bg-paper-sunken p-2 font-mono text-meta">
          <code>{(token as Tokens.Code).text}</code>
        </pre>
      );
    case 'hr':
      return <hr className="border-rule" />;
    case 'list': {
      const list = token as Tokens.List;
      const items = list.items.map((item, i) => (
        <li key={i}>
          {item.task && (
            <input
              type="checkbox"
              checked={item.checked ?? false}
              readOnly
              disabled
              className="mr-1.5 align-middle accent-ink"
            />
          )}
          {blocks(item.tokens)}
        </li>
      ));
      return list.ordered ? (
        <ol
          start={typeof list.start === 'number' ? list.start : 1}
          className="list-decimal space-y-1 pl-5"
        >
          {items}
        </ol>
      ) : (
        <ul className="list-disc space-y-1 pl-5">{items}</ul>
      );
    }
    case 'table': {
      const table = token as Tokens.Table;
      return (
        <div className="overflow-x-auto">
          <table className="border-collapse text-meta">
            <thead>
              <tr>
                {table.header.map((cell, i) => (
                  <th key={i} className="border border-rule px-2 py-1 text-left font-semibold">
                    {inline(cell.tokens)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="border border-rule px-2 py-1 align-top">
                      {inline(cell.tokens)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'html': {
      const text = stripTags((token as Tokens.HTML).text).trim();
      return text ? <p>{withMentions(text)}</p> : null;
    }
    case 'text': {
      const t = token as Tokens.Text;
      return <p>{t.tokens ? inline(t.tokens) : withMentions(t.text)}</p>;
    }
    default:
      return inlineToken(token);
  }
}
