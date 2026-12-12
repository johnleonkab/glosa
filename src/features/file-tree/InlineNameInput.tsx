import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';

interface InlineNameInputProps {
  initial: string;
  /** Accessible name, e.g. "Name of the new folder". */
  label: string;
  /** Select only the part before the extension ("plan" in "plan.md"), as file managers do. */
  selectStem?: boolean;
  /** Icon shown before the field (folder icon, file-type badge). */
  glyph: ReactNode;
  style: CSSProperties;
  /** Resolves to an error message to show, or null when done. */
  onSubmit: (name: string) => Promise<string | null>;
  onCancel: () => void;
}

/**
 * Name field shown in place inside the file tree, for new items and renames.
 * Enter or leaving the field saves; Escape cancels; an empty or unchanged name cancels.
 */
export function InlineNameInput(props: InlineNameInputProps) {
  const { initial, label, selectStem, glyph, style, onSubmit, onCancel } = props;
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    const dot = initial.lastIndexOf('.');
    el.setSelectionRange(0, selectStem && dot > 0 ? dot : initial.length);
  }, [initial, selectStem]);

  const submit = async () => {
    if (busy) return;
    const name = value.trim();
    if (name === '' || name === initial) {
      onCancel();
      return;
    }
    setBusy(true);
    const problem = await onSubmit(name);
    if (problem) {
      setError(problem);
      setBusy(false);
      input.current?.focus();
    }
  };

  return (
    <div style={style} className="py-0.5 pr-2">
      <div className="flex items-center gap-1">
        <span aria-hidden="true" className="w-3 shrink-0" />
        <span aria-hidden="true" className="flex w-7 shrink-0 items-center text-ink-muted">
          {glyph}
        </span>
        <input
          ref={input}
          value={value}
          aria-label={label}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          aria-busy={busy}
          readOnly={busy}
          maxLength={120}
          spellCheck={false}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void submit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
          onBlur={() => {
            // Leaving a field that shows an error gives up instead of looping on it.
            if (error) onCancel();
            else void submit();
          }}
          className={[
            'h-6 min-w-0 flex-1 rounded-sm border bg-paper-raised px-1.5 text-ui text-ink',
            error ? 'border-rubric' : 'border-lapis',
            busy ? 'text-ink-faint' : '',
          ].join(' ')}
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 pl-11 text-meta text-rubric">
          {error}
        </p>
      )}
    </div>
  );
}
