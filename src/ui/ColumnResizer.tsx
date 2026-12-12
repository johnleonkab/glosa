import { useRef } from 'react';

const STEP = 16;

interface ColumnResizerProps {
  label: string;
  /** id of the column this handle resizes. */
  controls: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (width: number) => void;
  /** Which side of the handle the column is on; dragging toward it shrinks the column. */
  side: 'left' | 'right';
}

/**
 * Drag handle between two columns. Also works from the keyboard (arrow keys, Home/End) as an
 * ARIA window splitter; double-click resets the width. Hidden on small screens.
 */
export function ColumnResizer(props: ColumnResizerProps) {
  const { label, controls, value, min, max, defaultValue, onChange, side } = props;
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const direction = side === 'left' ? 1 : -1;

  return (
    // A focusable separator is an interactive ARIA "window splitter"; jsx-a11y treats every
    // separator as static, so its two rules are disabled for this element only.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- see above
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { startX: e.clientX, startWidth: value };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        onChange(drag.current.startWidth + direction * (e.clientX - drag.current.startX));
      }}
      onPointerUp={(e) => {
        e.currentTarget.releasePointerCapture(e.pointerId);
        drag.current = null;
      }}
      onDoubleClick={() => {
        onChange(defaultValue);
      }}
      onKeyDown={(e) => {
        const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
        const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
        const next =
          e.key === grow
            ? value + STEP
            : e.key === shrink
              ? value - STEP
              : e.key === 'Home'
                ? min
                : e.key === 'End'
                  ? max
                  : null;
        if (next !== null) {
          e.preventDefault();
          onChange(next);
        }
      }}
      className="group relative hidden w-px shrink-0 cursor-col-resize touch-none bg-rule outline-none md:block"
    >
      {/* Wider invisible hit area; the visible line thickens on hover and focus. */}
      <span className="absolute inset-y-0 -left-1.5 -right-1.5" />
      <span className="pointer-events-none absolute inset-y-0 -left-px w-[3px] bg-lapis opacity-0 transition-opacity duration-100 group-hover:opacity-60 group-focus-visible:opacity-100" />
    </div>
  );
}
