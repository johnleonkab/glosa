import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SIDEBAR_MAX, SIDEBAR_MIN, useUiStore } from '../../state/ui';

const STEP = 16;

/**
 * Drag handle between the file tree and the document. Also works from the keyboard
 * (arrow keys, Home/End) as an ARIA window splitter; double-click resets the width.
 */
export function SidebarResizer({ controls }: { controls: string }) {
  const { t } = useTranslation();
  const width = useUiStore((s) => s.sidebarWidth);
  const setWidth = useUiStore((s) => s.setSidebarWidth);
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  return (
    // A focusable separator is an interactive ARIA "window splitter"; jsx-a11y treats every
    // separator as static, so its two rules are disabled for this element only.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('tree.resize')}
      aria-controls={controls}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      aria-valuenow={width}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- see above
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { startX: e.clientX, startWidth: width };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        setWidth(drag.current.startWidth + e.clientX - drag.current.startX);
      }}
      onPointerUp={(e) => {
        e.currentTarget.releasePointerCapture(e.pointerId);
        drag.current = null;
      }}
      onDoubleClick={() => {
        setWidth(288);
      }}
      onKeyDown={(e) => {
        const next =
          e.key === 'ArrowLeft'
            ? width - STEP
            : e.key === 'ArrowRight'
              ? width + STEP
              : e.key === 'Home'
                ? SIDEBAR_MIN
                : e.key === 'End'
                  ? SIDEBAR_MAX
                  : null;
        if (next !== null) {
          e.preventDefault();
          setWidth(next);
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
