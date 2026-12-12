import { useTranslation } from 'react-i18next';
import { basename } from '../../core/paths.ts';
import { FileTypeBadge } from '../../ui/FileTypeBadge';

interface TabBarProps {
  tabs: string[];
  active: string | undefined;
  changed: ReadonlySet<string>;
  panelId: (path: string) => string;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
}

/** Open documents. Closing a tab never loses work: unsaved changes stay on the device. */
export function TabBar({ tabs, active, changed, panelId, onSelect, onClose }: TabBarProps) {
  const { t } = useTranslation();
  if (tabs.length === 0) return null;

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
        const name = basename(path);
        return (
          <div
            key={path}
            className={[
              'group flex h-8 max-w-56 shrink-0 items-center rounded-t-md border border-b-0',
              selected
                ? 'border-rule bg-paper-raised text-ink shadow-[inset_0_2px_0_var(--rubric)]'
                : 'border-transparent text-ink-muted hover:bg-paper hover:text-ink',
            ].join(' ')}
          >
            <button
              type="button"
              role="tab"
              id={`tab-${panelId(path)}`}
              aria-selected={selected}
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
                if (e.key === 'ArrowRight') focusTab(index + 1);
                else if (e.key === 'ArrowLeft') focusTab(index - 1);
                else if (e.key === 'Delete') onClose(path);
              }}
              className="flex h-full min-w-0 items-center gap-1 pl-2.5 pr-1 text-meta"
            >
              <FileTypeBadge name={name} />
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
