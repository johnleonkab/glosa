import { Fragment } from 'react';

const TOKENS = /(@[A-Za-z\d](?:[A-Za-z\d-]{0,38})|https?:\/\/[^\s<>()]+)/g;

/** Comment text as written: line breaks kept, @mentions and links highlighted. Never HTML. */
export function CommentText({ text, className = '' }: { text: string; className?: string }) {
  const parts = text.split(TOKENS);
  return (
    <p className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        if (part.startsWith('@')) {
          return (
            <span key={i} className="font-medium text-lapis">
              {part}
            </span>
          );
        }
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noreferrer"
            className="break-all text-lapis underline underline-offset-2"
          >
            {part}
          </a>
        );
      })}
    </p>
  );
}
