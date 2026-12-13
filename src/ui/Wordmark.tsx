/**
 * "Glosa" set in IBM Plex Serif, followed by a proofreader's caret (‸) in blue pencil: the mark a
 * copy editor draws to say "insert here". It is Glosa's signature detail.
 */
export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'text-title' : 'text-lede';
  return (
    <span
      className={`inline-flex items-baseline font-serif font-semibold tracking-tight text-ink ${cls}`}
    >
      Glosa
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 12 10"
        className="ml-[0.08em] h-[0.42em] w-[0.5em] translate-y-[0.18em] text-lapis"
      >
        <path
          d="M1.5 9 6 2l4.5 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
