import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, ChevronIcon } from './icons';

export interface SelectOption<V extends string> {
  value: V;
  label: string;
  icon?: ReactNode;
}

interface SelectProps<V extends string> {
  /** Accessible name. */
  label: string;
  value: V;
  options: readonly SelectOption<V>[];
  onChange: (value: V) => void;
  /** Classes for the trigger (width, flex…). */
  className?: string;
}

/**
 * Glosa's own select (WAI-ARIA "select-only combobox"): a button that opens a list of options.
 * Arrow keys, Home/End and typing a letter move; Enter or Space pick; Escape closes the list only.
 * Used instead of the browser's <select> where it sits among Glosa's own controls.
 */
export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: SelectProps<V>) {
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const [active, setActive] = useState(selected);
  const typed = useRef({ text: '', at: 0 });
  const current = options[selected];

  // Keep the active option in view.
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${String(active)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => {
    setActive(selected);
    setOpen(true);
  };
  const pick = (index: number) => {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onChange(option.value);
  };

  /** Typing letters jumps to the next option starting with them. */
  const typeahead = (key: string) => {
    const now = Date.now();
    const text = (now - typed.current.at < 600 ? typed.current.text : '') + key.toLowerCase();
    typed.current = { text, at: now };
    const from = open ? active : selected;
    const order = [...options.keys()].map(
      (i) => (from + (text.length === 1 ? 1 : 0) + i) % options.length,
    );
    const found = order.find((i) => options[i]?.label.toLowerCase().startsWith(text));
    if (found === undefined) return;
    if (open) setActive(found);
    else pick(found);
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${String(active)}` : undefined}
        onClick={() => {
          if (open) setOpen(false);
          else show();
        }}
        onBlur={() => {
          setOpen(false);
        }}
        onKeyDown={(e) => {
          const last = options.length - 1;
          if (!open) {
            if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
              e.preventDefault();
              show();
            } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
              typeahead(e.key);
            }
            return;
          }
          if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1));
          else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
          else if (e.key === 'Home') setActive(0);
          else if (e.key === 'End') setActive(last);
          else if (e.key === 'Enter' || e.key === ' ') pick(active);
          else if (e.key === 'Escape') {
            // Closes the list only, not the panel or dialog around it.
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === 'Tab') {
            pick(active);
            return;
          } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
            typeahead(e.key);
          } else return;
          e.preventDefault();
        }}
        className="flex h-8 w-full items-center gap-2 rounded-sm border border-rule-strong bg-paper pl-2.5 pr-2 text-left text-ui text-ink transition-colors duration-100 hover:border-ink-faint aria-expanded:border-ink-faint"
      >
        {current?.icon && <span className="shrink-0 text-ink-muted">{current.icon}</span>}
        <span className="min-w-0 flex-1 truncate">{current?.label}</span>
        <ChevronIcon
          width={12}
          height={12}
          aria-hidden="true"
          className={`shrink-0 text-ink-faint transition-transform duration-100 ${open ? '-rotate-90' : 'rotate-90'}`}
        />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          data-motion=""
          className="motion-pop-in absolute left-0 top-full z-40 mt-1 max-h-64 w-max min-w-full max-w-80 origin-top-left overflow-y-auto rounded-lg border border-rule-strong bg-paper-raised p-1 shadow-sheet"
        >
          {options.map((option, i) => (
            // Keyboard goes through the button (aria-activedescendant); the mouse picks here.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- see above
            <li
              key={option.value}
              id={`${id}-${String(i)}`}
              role="option"
              aria-selected={option.value === value}
              data-index={i}
              onMouseDown={(e) => {
                // Keep focus on the button, so picking doesn't blur and close first.
                e.preventDefault();
              }}
              onMouseMove={() => {
                if (i !== active) setActive(i);
              }}
              onClick={() => {
                pick(i);
              }}
              className={`flex h-8 cursor-pointer items-center gap-2 rounded-sm px-2 text-ui ${
                i === active ? 'bg-paper-sunken text-ink' : 'text-ink-muted'
              }`}
            >
              {option.icon && <span className="shrink-0">{option.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              <span className="w-4 shrink-0 text-ink">
                {option.value === value && <CheckIcon width={14} height={14} />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
