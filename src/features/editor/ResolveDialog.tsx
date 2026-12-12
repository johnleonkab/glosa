import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Choice, type MergeBlock } from '../../core/markdown/merge.ts';
import { Button } from '../../ui/Button';

interface ResolveDialogProps {
  open: boolean;
  /** Who saved the other version, when known. */
  by: string | null;
  blocks: MergeBlock[];
  onCancel: () => void;
  onApply: (choices: Choice[]) => void;
}

/** The last line before a part, so the person can tell where it is in the document. */
function contextBefore(blocks: MergeBlock[], index: number): string {
  const previous = blocks[index - 1];
  if (previous?.kind !== 'same') return '';
  const lines = previous.text.split('\n').filter((l) => l.trim() !== '');
  return lines.at(-1) ?? '';
}

function Side({ text, emptyLabel }: { text: string; emptyLabel: string }) {
  return text.trim() === '' ? (
    <p className="font-serif text-ui italic text-ink-faint">{emptyLabel}</p>
  ) : (
    <p className="whitespace-pre-wrap break-words font-serif text-ui text-ink">{text}</p>
  );
}

/**
 * Both people changed the same parts of a document. For each part, the person keeps their
 * version, the other one, or both. Everything else was already combined.
 */
export function ResolveDialog({ open, by, blocks, onCancel, onApply }: ResolveDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const parts = blocks.flatMap((b, i) => (b.kind === 'choice' ? [{ block: b, index: i }] : []));
  const [choices, setChoices] = useState<Choice[]>([]);
  const name = by ?? t('incoming.someone');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setChoices(parts.map(() => 'mine'));
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    // Choices reset each time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setAll = (choice: Choice) => {
    setChoices(parts.map(() => choice));
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(52rem,calc(100vw-2rem))] rounded-md border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <form
        method="dialog"
        className="flex max-h-[calc(100vh-2rem)] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          onApply(choices);
        }}
      >
        <div className="border-b border-rule p-6 pb-4">
          <h2 id={titleId} className="font-serif text-lede font-medium">
            {t('incoming.dialog.title')}
          </h2>
          <p className="mt-2 text-ink-muted">{t('incoming.dialog.body', { name })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-8 px-3"
              onClick={() => {
                setAll('mine');
              }}
            >
              {t('incoming.dialog.allMine')}
            </Button>
            <Button
              variant="outline"
              className="h-8 px-3"
              onClick={() => {
                setAll('theirs');
              }}
            >
              {t('incoming.dialog.allTheirs', { name })}
            </Button>
          </div>
        </div>

        <ol className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
          {parts.map(({ block, index }, i) => {
            const context = contextBefore(blocks, index);
            const choice = choices[i] ?? 'mine';
            const options: { value: Choice; label: string; text: string }[] = [
              { value: 'mine', label: t('incoming.dialog.mine'), text: block.mine },
              { value: 'theirs', label: t('incoming.dialog.theirs', { name }), text: block.theirs },
            ];
            return (
              <li key={index}>
                <fieldset>
                  <legend className="text-meta font-semibold text-ink-muted">
                    {t('incoming.dialog.part', { n: i + 1, total: parts.length })}
                  </legend>
                  {context && (
                    <p className="mt-1 truncate font-serif text-meta text-ink-faint">
                      {t('incoming.dialog.after')} {context}
                    </p>
                  )}
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    {options.map((o) => (
                      <label
                        key={o.value}
                        className={`flex cursor-pointer flex-col gap-2 rounded-md border p-3 ${
                          choice === o.value || choice === 'both'
                            ? 'border-note bg-paper'
                            : 'border-rule hover:border-rule-strong'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-meta font-semibold">
                          <input
                            type="radio"
                            name={`part-${i}`}
                            checked={choice === o.value}
                            onChange={() => {
                              setChoices((all) => all.map((c, j) => (j === i ? o.value : c)));
                            }}
                            className="accent-ink"
                          />
                          {o.label}
                        </span>
                        <Side text={o.text} emptyLabel={t('incoming.dialog.removed')} />
                      </label>
                    ))}
                  </div>
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-meta text-ink-muted">
                    <input
                      type="radio"
                      name={`part-${i}`}
                      checked={choice === 'both'}
                      onChange={() => {
                        setChoices((all) => all.map((c, j) => (j === i ? 'both' : c)));
                      }}
                      className="accent-ink"
                    />
                    {t('incoming.dialog.both')}
                  </label>
                </fieldset>
              </li>
            );
          })}
        </ol>

        <div className="flex justify-end gap-2 border-t border-rule p-4">
          <Button variant="quiet" onClick={onCancel}>
            {t('incoming.dialog.cancel')}
          </Button>
          <Button variant="primary" type="submit">
            {t('incoming.dialog.apply')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
