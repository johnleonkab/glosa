import { Fragment, useId, useRef, useState, type InputHTMLAttributes } from 'react';

interface ComboboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'list'
> {
  /** Accessible name of the field. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Suggestions; the ones containing what was typed are offered. Free text is allowed too. */
  options: readonly string[];
  /** Most suggestions shown at once. */
  limit?: number;
}

/** The suggestion with the typed part set in ink, like quick open's matches. */
function Marked({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-ink">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/**
 * A text field with suggestions (WAI-ARIA combobox with a list): typing narrows them, arrow keys
 * move, Enter picks, Escape closes. Glosa's own instead of the browser's autocomplete, so it looks
 * and behaves the same everywhere.
 */
export function Combobox({
  label,
  value,
  onChange,
  options,
  limit = 50,
  className = '',
  ...rest
}: ComboboxProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = value.trim().toLowerCase();
  const shown = options
    .filter((o) => o.toLowerCase().includes(query) && o !== value)
    .slice(0, limit);
  const expanded = open && shown.length > 0;
  const current = active < shown.length ? active : -1;

  const pick = (option: string) => {
    onChange(option);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        {...rest}
        ref={input}
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={expanded && current >= 0 ? `${id}-${String(current)}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => {
          setOpen(true);
        }}
        onClick={() => {
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            if (shown.length === 0) return;
            const down = e.key === 'ArrowDown';
            const n = shown.length;
            // From the field, down goes to the first suggestion and up to the last.
            setActive(current === -1 ? (down ? 0 : n - 1) : (current + (down ? 1 : -1) + n) % n);
            return;
          }
          if (e.key === 'Enter' && expanded && current >= 0) {
            e.preventDefault();
            const option = shown[current];
            if (option !== undefined) pick(option);
            return;
          }
          if (e.key === 'Escape' && expanded) {
            // Closes the list only, not the panel or dialog around it.
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
            setActive(-1);
          }
        }}
        className={className}
      />
      {expanded && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          data-motion=""
          className="motion-pop-in absolute left-0 top-full z-40 mt-1 max-h-56 min-w-full overflow-y-auto rounded-lg border border-rule-strong bg-paper-raised p-1 shadow-sheet"
        >
          {shown.map((option, i) => (
            <Fragment key={option}>
              {/* Keyboard goes through the field (aria-activedescendant); the mouse picks here. */}
              {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events -- see above */}
              <li
                id={`${id}-${String(i)}`}
                role="option"
                aria-selected={i === current}
                onMouseDown={(e) => {
                  // Keep focus in the field, so the pick doesn't blur and close first.
                  e.preventDefault();
                }}
                onMouseMove={() => {
                  if (i !== current) setActive(i);
                }}
                onClick={() => {
                  pick(option);
                  input.current?.focus();
                }}
                className={`cursor-pointer truncate whitespace-nowrap rounded-sm px-2 py-1 text-ui ${
                  i === current ? 'bg-paper-sunken text-ink' : 'text-ink-muted'
                }`}
              >
                <Marked text={option} query={value.trim()} />
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}
