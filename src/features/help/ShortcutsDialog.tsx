import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useHelpStore } from '../../state/help';
import { Button } from '../../ui/Button';
import { SHORTCUTS, shortcut, shortcutLabel } from '../../ui/shortcuts';

/** Every keyboard shortcut, grouped by where it works. Opened with ⌘/ (Ctrl+/). */
export function ShortcutsDialog() {
  const { t } = useTranslation();
  const open = useHelpStore((s) => s.shortcutsOpen);
  const setOpen = useHelpStore((s) => s.setShortcutsOpen);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: t('shortcuts.general'),
      rows: [
        [t('shortcuts.help'), shortcutLabel(SHORTCUTS.shortcuts)],
        [t('settings.title'), shortcutLabel(SHORTCUTS.settings)],
      ],
    },
    {
      title: t('shortcuts.space'),
      rows: [
        [t('tree.toggle'), shortcutLabel(SHORTCUTS.toggleFiles)],
        [t('drafts.title'), shortcutLabel(SHORTCUTS.drafts)],
        [t('create.newDocument'), shortcutLabel(SHORTCUTS.newDocument)],
        [t('tree.rename'), 'F2'],
        [t('delete.action'), t('shortcuts.deleteKeys', { cmd: shortcut('⌫') })],
        [t('shortcuts.itemMenu'), t('shortcuts.menuKeys')],
      ],
    },
    {
      title: t('shortcuts.document'),
      rows: [
        [t('editor.saveVersion'), shortcutLabel(SHORTCUTS.saveVersion)],
        [t('comments.comment'), shortcutLabel(SHORTCUTS.comment)],
        [t('toolbar.bold'), shortcut('B')],
        [t('toolbar.italic'), shortcut('I')],
        [t('toolbar.strike'), shortcut('S', true)],
        [t('toolbar.code'), shortcut('E')],
        [t('toolbar.link'), shortcut('K')],
        [t('toolbar.undo'), shortcut('Z')],
        [t('toolbar.redo'), shortcut('Z', true)],
      ],
    },
    {
      title: t('shortcuts.comments'),
      rows: [[t('shortcuts.send'), shortcut('↵')]],
    },
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        setOpen(false);
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="border-b border-rule px-6 pb-4 pt-6">
        <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
          {t('shortcuts.title')}
        </h2>
      </div>
      <div className="grid gap-x-10 gap-y-6 p-6 sm:grid-cols-2">
        {groups.map((group) => (
          <section key={group.title} aria-labelledby={`${id}-${group.title}`}>
            <h3 id={`${id}-${group.title}`} className="mb-2 text-meta font-semibold text-ink-muted">
              {group.title}
            </h3>
            <dl className="space-y-1.5">
              {group.rows.map(([label, keys]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 text-ui">
                  <dt className="text-ink">{label}</dt>
                  <dd>
                    <kbd className="rounded-sm border border-rule-strong bg-paper px-1.5 py-0.5 font-sans text-meta text-ink-muted">
                      {keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule px-6 py-4">
        <Button
          variant="quiet"
          onClick={() => {
            setOpen(false);
          }}
        >
          {t('shortcuts.close')}
        </Button>
      </div>
    </dialog>
  );
}
