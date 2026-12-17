import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MenuShortcut } from './MenuShortcut';
import { shortcutProps, type Shortcut } from './shortcuts';

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Shown on the right, as in native menus. */
  shortcut?: Shortcut;
  onSelect: () => void;
}

interface MenuButtonProps {
  label: string;
  items: MenuItem[];
  disabled?: boolean;
  /** Visible content of the trigger (a glyph). The label is its accessible name. */
  children: ReactNode;
  className?: string;
  /** Which edge of the button the menu lines up with (it opens towards the other side). */
  align?: 'start' | 'end';
}

/**
 * Button that opens a small menu (WAI-ARIA menu button pattern): arrow keys move,
 * Enter selects, Escape or a click outside closes and returns focus to the button.
 */
export function MenuButton(props: MenuButtonProps) {
  const { label, items, disabled, children, className = '', align = 'end' } = props;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  const openAt = (index: number) => {
    setActive((index + items.length) % items.length);
    setOpen(true);
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        disabled={disabled}
        onClick={() => {
          if (open) close(false);
          else openAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            openAt(0);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            openAt(items.length - 1);
          }
        }}
        className={className}
      >
        {/* contents: the trigger's own flex lays out what it shows (avatar, name, glyph). */}
        <span aria-hidden="true" className="contents">
          {children}
        </span>
      </button>

      {open && (
        <div
          id={`${id}-menu`}
          role="menu"
          data-motion=""
          aria-label={label}
          // Focus lives on the items (roving tabindex); the menu itself is only programmatically focusable.
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => (i + 1) % items.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => (i - 1 + items.length) % items.length);
            } else if (e.key === 'Home') {
              e.preventDefault();
              setActive(0);
            } else if (e.key === 'End') {
              e.preventDefault();
              setActive(items.length - 1);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              close(true);
            } else if (e.key === 'Tab') {
              close(false);
            }
          }}
          className={`motion-pop-in absolute ${align === 'end' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'} top-full z-20 mt-1 min-w-48 rounded-lg border border-rule-strong bg-paper-raised py-1 shadow-sheet`}
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              type="button"
              role="menuitem"
              {...shortcutProps(item.shortcut)}
              tabIndex={index === active ? 0 : -1}
              onClick={() => {
                close(true);
                item.onSelect();
              }}
              onMouseEnter={() => {
                setActive(index);
              }}
              className="mx-1 flex w-[calc(100%-0.5rem)] items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-ui text-ink hover:bg-paper-sunken focus:bg-paper-sunken focus:outline-none"
            >
              {item.icon && <span className="text-ink-muted">{item.icon}</span>}
              {item.label}
              <MenuShortcut shortcut={item.shortcut} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
