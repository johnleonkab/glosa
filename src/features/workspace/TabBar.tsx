import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dropBefore } from '../../core/order.ts';
import { basename } from '../../core/paths.ts';
import { displayFileName } from '../../core/views/view.ts';
import { FileTypeBadge } from '../../ui/FileTypeBadge';

interface TabBarProps {
  tabs: string[];
  active: string | undefined;
  changed: ReadonlySet<string>;
  panelId: (path: string) => string;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
  /** Moves a tab just before another (or to the end, with null). */
  onReorder: (path: string, before: string | null) => void;
}

/**
 * Open documents, in the order the person puts them: drag a tab, or ⌥⇧← / ⌥⇧→ from the
 * keyboard. Closing a tab never loses work: unsaved changes stay on the device.
 */
export function TabBar(props: TabBarProps) {
  const { tabs, active, changed, panelId, onSelect, onClose, onReorder } = props;
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<string | null>(null);
  /** Where the dragged tab would land: before this tab. */
  const [over, setOver] = useState<string | null>(null);
  if (tabs.length === 0) return null;

  const drop = (target: string) => {
    if (dragging === null) return;
    const before = dropBefore(tabs, dragging, target);
    if (before !== undefined) onReorder(dragging, before);
  };

  const focusTab = (index: number) => {
    const path = tabs[(index + tabs.length) % tabs.length];
    if (path === undefined) return;
    onSelect(path);
    document.getElementById(`tab-${panelId(path)}`)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t('tabs.label')}
      className="flex h-9 shrink-0 items-end gap-0.5 overflow-x-auto border-b border-rule bg-paper-sunken px-1.5"
    >
      {tabs.map((path, index) => {
        const selected = path === active;
        const dirty = changed.has(path);
        const name = displayFileName(path);
        return (
          <div
            key={path}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', name);
              setDragging(path);
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
            }}
            onDragOver={(e) => {
              if (dragging === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over !== path) setOver(path);
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(path);
              setDragging(null);
              setOver(null);
            }}
            className={[
              'group relative flex h-8 max-w-56 shrink-0 items-center rounded-t-md border border-b-0',
              dragging === path ? 'opacity-50' : '',
              selected
                ? 'border-rule bg-paper-raised text-ink shadow-[inset_0_2px_0_var(--ink)]'
                : 'border-transparent text-ink-muted hover:bg-paper hover:text-ink',
            ].join(' ')}
          >
            {/* Where the dragged tab lands: a blue-pencil mark on the side it goes to. */}
            {over === path && dragging !== null && dragging !== path && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 w-0.5 rounded-sm bg-lapis ${
                  tabs.indexOf(dragging) < index ? '-right-0.5' : '-left-0.5'
                }`}
              />
            )}
            <button
              type="button"
              role="tab"
              id={`tab-${panelId(path)}`}
              aria-selected={selected}
              aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"
              aria-controls={panelId(path)}
              tabIndex={selected || (active === undefined && index === 0) ? 0 : -1}
              title={path}
              onClick={() => {
                onSelect(path);
              }}
              onAuxClick={(e) => {
                if (e.button === 1) onClose(path);
              }}
              onKeyDown={(e) => {
                if (e.altKey && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                  e.preventDefault();
                  const right = e.key === 'ArrowRight';
                  if (right && index < tabs.length - 1) onReorder(path, tabs[index + 2] ?? null);
                  if (!right && index > 0) onReorder(path, tabs[index - 1] ?? null);
                  return;
                }
                if (e.key === 'ArrowRight') focusTab(index + 1);
                else if (e.key === 'ArrowLeft') focusTab(index - 1);
                else if (e.key === 'Delete') onClose(path);
              }}
              className="flex h-full min-w-0 items-center gap-1 pl-2.5 pr-1 text-meta"
            >
              <FileTypeBadge name={basename(path)} />
              <span className="truncate">{name}</span>
              {dirty && (
                <span
                  role="img"
                  aria-label={t('tree.unsaved')}
                  className="size-1.5 shrink-0 rounded-full bg-rubric"
                />
              )}
            </button>
            <button
              type="button"
              aria-label={t('tabs.close', { name })}
              title={t('tabs.close', { name })}
              tabIndex={-1}
              onClick={() => {
                onClose(path);
              }}
              className={[
                'mr-1 grid size-5 place-items-center rounded-sm text-ink-faint hover:bg-paper-sunken hover:text-ink',
                selected ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
              ].join(' ')}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
