import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** A command or snippet to copy. The copy button says what happened, then resets. */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-md border border-rule bg-paper-sunken">
      {/* The button sits in its own bar so it never covers a long line of code. */}
      <div className="flex items-center justify-between gap-3 border-b border-rule px-3 py-1.5">
        <p className="text-meta text-ink-muted">{label}</p>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => {
                setCopied(false);
              }, 1500);
            });
          }}
          className="rounded-sm border border-rule-strong bg-paper-raised px-2 py-0.5 text-meta text-ink-muted hover:text-ink"
          aria-live="polite"
        >
          {copied ? t('common.copied') : t('common.copy')}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[0.8125rem] leading-relaxed text-ink">
        <code>{code}</code>
      </pre>
    </div>
  );
}
