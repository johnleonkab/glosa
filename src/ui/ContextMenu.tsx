import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MenuItem } from './MenuButton';
import { MenuShortcut } from './MenuShortcut';
import { shortcutProps } from './shortcuts';

export interface ContextMenuItem extends MenuItem {
  /** Destructive (delete): set in correction red. */
  danger?: boolean;
  /** Draws a rule above the item, to group actions. */
  separated?: boolean;
}

interface ContextMenuProps {
  /** Where it opens: the pointer, or the item when opened from the keyboard. */
  x: number;
  y: number;
  label: string;
  items: ContextMenuItem[];
  /** Closes it; `refocus` says whether focus should go back to where it was. */
  onClose: (refocus: boolean) => void;
}

/**
 * A menu at the pointer instead of the browser's own (WAI-ARIA menu pattern): arrow keys move,
 * Enter selects, Escape, Tab, a click outside or scrolling close it.
 */
export function ContextMenu({ x, y, label, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({ left: x, top: y });

  // Keep it inside the window.
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    const margin = 8;
    setPosition({
      left: Math.max(margin, Math.min(x, window.innerWidth - width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - height - margin)),
    });
  }, [x, y]);

  useEffect(() => {
    itemRefs.current[active]?.focus();
  }, [active]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose(false);
    };
    const onScroll = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose(false);
    };
    const onResize = () => {
      onClose(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      data-motion=""
      aria-label={label}
      tabIndex={-1}
      style={{ left: position.left, top: position.top }}
      onContextMenu={(e) => {
        e.preventDefault();
      }}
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
          onClose(true);
        } else if (e.key === 'Tab') {
          e.preventDefault();
          onClose(true);
        }
      }}
      className="motion-pop-in fixed z-30 min-w-52 rounded-lg border border-rule-strong bg-paper-raised py-1 shadow-sheet"
    >
      {items.map((item, index) => (
        <div key={item.id}>
          {item.separated && <div role="separator" className="mx-2 my-1 border-t border-rule" />}
          <button
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            type="button"
            role="menuitem"
            {...shortcutProps(item.shortcut)}
            tabIndex={index === active ? 0 : -1}
            onClick={() => {
              onClose(false);
              item.onSelect();
            }}
            onMouseEnter={() => {
              setActive(index);
            }}
            className={`mx-1 flex w-[calc(100%-0.5rem)] items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-ui hover:bg-paper-sunken focus:bg-paper-sunken focus:outline-none ${
              item.danger ? 'text-rubric' : 'text-ink'
            }`}
          >
            {item.icon && (
              <span className={item.danger ? 'text-rubric' : 'text-ink-muted'}>{item.icon}</span>
            )}
            {item.label}
            <MenuShortcut shortcut={item.shortcut} />
          </button>
        </div>
      ))}
    </div>
  );
}
