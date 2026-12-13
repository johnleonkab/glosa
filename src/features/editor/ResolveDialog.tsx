import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type MergeBlock, type Resolution } from '../../core/markdown/merge.ts';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { WordDiff } from '../drafts/WordDiff';

/** A file both sides changed. */
export type ResolveItem =
  /** A document: decided part by part. */
  | { kind: 'text'; path: string; blocks: MergeBlock[] }
  /** Any other file, or one removed on one side: decided as a whole. */
  | { kind: 'whole'; path: string; mine: 'changed' | 'removed'; theirs: 'changed' | 'removed' };

interface ResolveDialogProps {
  open: boolean;
  /** Names of the two sides, as shown on each option. */
  mineLabel: string;
  theirsLabel: string;
  /** One sentence under the title: who changed what. */
  body: string;
  items: ResolveItem[];
  /** Show each file's path (when there is more than one, or it isn't the open document). */
  showPaths?: boolean;
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  /** One list of resolutions per item, one per part ('mine' or 'theirs' for whole files). */
  onApply: (resolutions: Resolution[][]) => void;
}

type Part =
  | { item: number; part: number; kind: 'text'; block: Extract<MergeBlock, { kind: 'choice' }> }
  | { item: number; part: number; kind: 'whole'; mine: string; theirs: string };

/** The last line before a part, so the person can tell where it is in the document. */
function contextBefore(blocks: MergeBlock[], index: number): string {
  const previous = blocks[index - 1];
  if (previous?.kind !== 'same') return '';
  const lines = previous.text.split('\n').filter((l) => l.trim() !== '');
  return lines.at(-1) ?? '';
}

/**
 * Both sides changed the same parts. For each part (a paragraph, a list item…), the person keeps
 * their version, the other one, both, or writes it again. Everything else was already combined.
 */
export function ResolveDialog(props: ResolveDialogProps) {
  const { open, mineLabel, theirsLabel, body, items, showPaths = false, busy = false } = props;
  const { error = null, onCancel, onApply } = props;
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [choices, setChoices] = useState<Resolution[][]>([]);

  const fresh = () =>
    items.map((item) =>
      item.kind === 'whole'
        ? ['mine' as const]
        : item.blocks.flatMap((b) => (b.kind === 'choice' ? ['mine' as const] : [])),
    );

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setChoices(fresh());
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    // Choices reset each time the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = (item: number, part: number, value: Resolution) => {
    setChoices((all) =>
      all.map((list, i) => (i === item ? list.map((c, j) => (j === part ? value : c)) : list)),
    );
  };

  const setAll = (side: 'mine' | 'theirs') => {
    setChoices(fresh().map((list) => list.map(() => side)));
  };

  const total = items.reduce(
    (n, item) =>
      n + (item.kind === 'whole' ? 1 : item.blocks.filter((b) => b.kind === 'choice').length),
    0,
  );

  const wholeLabel = (state: 'changed' | 'removed') =>
    state === 'removed' ? t('incoming.dialog.removedFile') : t('incoming.dialog.changedFile');

  /** Parts are numbered across all files: the first part of each file is at its offset. */
  const offsets = items.map((_, i) =>
    items
      .slice(0, i)
      .reduce(
        (n, item) =>
          n + (item.kind === 'whole' ? 1 : item.blocks.filter((b) => b.kind === 'choice').length),
        0,
      ),
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(60rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <form
        method="dialog"
        className="flex max-h-[calc(100vh-2rem)] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) onApply(choices);
        }}
      >
        <div className="border-b border-rule px-6 pb-4 pt-6">
          <h2 id={titleId} className="font-serif text-lede font-medium">
            {t('incoming.dialog.title')}
          </h2>
          <p className="mt-2 text-ink-muted">{body}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAll('mine');
              }}
            >
              {t('incoming.dialog.allOf', { name: mineLabel })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAll('theirs');
              }}
            >
              {t('incoming.dialog.allOf', { name: theirsLabel })}
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto p-6">
          {items.map((item, itemIndex) => {
            const parts: Part[] =
              item.kind === 'whole'
                ? [
                    {
                      item: itemIndex,
                      part: 0,
                      kind: 'whole',
                      mine: wholeLabel(item.mine),
                      theirs: wholeLabel(item.theirs),
                    },
                  ]
                : item.blocks
                    .flatMap((b) => (b.kind === 'choice' ? [b] : []))
                    .map((block, part) => ({
                      item: itemIndex,
                      part,
                      kind: 'text' as const,
                      block,
                    }));
            const choiceIndexes =
              item.kind === 'text'
                ? item.blocks.flatMap((b, i) => (b.kind === 'choice' ? [i] : []))
                : [];
            return (
              <section key={item.path} aria-label={showPaths ? item.path : undefined}>
                {showPaths && (
                  <h3 className="mb-3 border-b border-rule pb-1 font-mono text-meta text-ink">
                    {item.path}
                  </h3>
                )}
                <ol className="space-y-6">
                  {parts.map((p) => {
                    const choice = choices[p.item]?.[p.part] ?? 'mine';
                    const writing = typeof choice === 'object';
                    const context =
                      item.kind === 'text'
                        ? contextBefore(item.blocks, choiceIndexes[p.part] ?? 0)
                        : '';
                    const name = `part-${p.item}-${p.part}`;
                    const options = [
                      { value: 'mine' as const, label: mineLabel },
                      { value: 'theirs' as const, label: theirsLabel },
                    ];
                    return (
                      <li key={name}>
                        <fieldset>
                          <legend className="text-meta font-semibold text-ink-muted">
                            {t('incoming.dialog.part', {
                              n: (offsets[p.item] ?? 0) + p.part + 1,
                              total,
                            })}
                          </legend>
                          {context && (
                            <p className="mt-1 truncate font-serif text-meta text-ink-faint">
                              {t('incoming.dialog.after')} {context}
                            </p>
                          )}
                          <div className="mt-2 grid gap-2 md:grid-cols-2">
                            {options.map((o) => {
                              const selected = choice === o.value || choice === 'both';
                              return (
                                <label
                                  key={o.value}
                                  className={`flex cursor-pointer flex-col gap-2 rounded-md border p-3 ${
                                    selected
                                      ? 'border-note bg-paper'
                                      : 'border-rule hover:border-rule-strong'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 text-meta font-semibold">
                                    <input
                                      type="radio"
                                      name={name}
                                      checked={choice === o.value}
                                      onChange={() => {
                                        choose(p.item, p.part, o.value);
                                      }}
                                      className="accent-ink"
                                    />
                                    {o.label}
                                  </span>
                                  {p.kind === 'whole' ? (
                                    <p className="font-serif text-ui text-ink-muted">
                                      {p[o.value]}
                                    </p>
                                  ) : p.block[o.value].trim() === '' ? (
                                    <p className="font-serif text-ui italic text-ink-faint">
                                      {t('incoming.dialog.removed')}
                                    </p>
                                  ) : (
                                    <p className="whitespace-pre-wrap break-words font-serif text-ui text-ink">
                                      <WordDiff before={p.block.base} after={p.block[o.value]} />
                                    </p>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                          {p.kind === 'text' && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-meta text-ink-muted">
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="radio"
                                  name={name}
                                  checked={choice === 'both'}
                                  onChange={() => {
                                    choose(p.item, p.part, 'both');
                                  }}
                                  className="accent-ink"
                                />
                                {t('incoming.dialog.both')}
                              </label>
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="radio"
                                  name={name}
                                  checked={writing}
                                  onChange={() => {
                                    choose(p.item, p.part, {
                                      text:
                                        p.block.mine.trim() === '' ? p.block.theirs : p.block.mine,
                                    });
                                  }}
                                  className="accent-ink"
                                />
                                {t('incoming.dialog.write')}
                              </label>
                            </div>
                          )}
                          {writing && (
                            <label className="mt-2 block">
                              <span className="sr-only">{t('incoming.dialog.writeLabel')}</span>
                              <textarea
                                value={choice.text}
                                onChange={(e) => {
                                  choose(p.item, p.part, { text: e.target.value });
                                }}
                                rows={Math.min(12, Math.max(3, choice.text.split('\n').length + 1))}
                                className="w-full rounded-md border border-note bg-paper p-3 font-serif text-ui text-ink"
                              />
                            </label>
                          )}
                        </fieldset>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>

        {error && (
          <div className="border-t border-rule px-6 py-3">
            <Notice tone="change">{error}</Notice>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule px-6 py-4">
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            {t('incoming.dialog.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? t('incoming.dialog.applying') : t('incoming.dialog.apply')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
