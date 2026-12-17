import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface PopoverProps {
  /** Accessible name of the trigger and the panel. */
  label: string;
  /** Visible content of the trigger. */
  trigger: ReactNode;
  /** True when something is set (filters in use…): the trigger shows it. */
  active?: boolean;
  /** Which side of the trigger the panel lines up with. */
  align?: 'start' | 'end';
  children: ReactNode;
}

/**
 * A button that opens a small panel of controls under it (disclosure pattern). Escape or a
 * click outside closes it; Escape gives focus back to the button.
 */
export function Popover({
  label,
  trigger,
  active = false,
  align = 'start',
  children,
}: PopoverProps) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const open = phase === 'open';

  const close = (refocus: boolean) => {
    setPhase((p) => (p === 'open' ? 'closing' : p));
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // The first control inside gets focus, so the keyboard lands where the work is.
    panel.current
      ?.querySelector<HTMLElement>('input, select, button, [tabindex]:not([tabindex="-1"])')
      ?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      close(true);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // If the closing animation can't run, don't leave the panel half-closed.
  useEffect(() => {
    if (phase !== 'closing') return;
    const timer = setTimeout(() => {
      setPhase('closed');
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [phase]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (open) close(false);
          else setPhase('open');
        }}
        className={`flex h-7 items-center gap-1.5 rounded-sm px-2 text-ui transition-colors duration-100 hover:bg-paper-sunken hover:text-ink aria-expanded:bg-paper-sunken aria-expanded:text-ink ${
          active ? 'text-lapis' : 'text-ink-muted'
        }`}
      >
        {trigger}
      </button>
      {phase !== 'closed' && (
        <div
          ref={panel}
          id={id}
          role="group"
          aria-label={label}
          data-motion=""
          onAnimationEnd={() => {
            if (phase === 'closing') setPhase('closed');
          }}
          className={`absolute top-full z-30 mt-1 w-[min(30rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-3 shadow-sheet ${
            align === 'end' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          } ${phase === 'closing' ? 'motion-pop-out' : 'motion-pop-in'}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
