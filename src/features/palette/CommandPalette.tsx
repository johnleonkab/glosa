import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fuzzyMatch, fuzzyMatchPath, type FuzzyMatch } from '../../core/search.ts';
import { usePaletteStore, type PaletteItem } from '../../state/palette';
import { SearchIcon } from '../../ui/icons';
import { MenuShortcut } from '../../ui/MenuShortcut';

/** How many of each kind are listed; typing narrows them down. */
const LIMITS: Record<PaletteItem['group'], number> = {
  recent: 6,
  files: 40,
  drafts: 8,
  actions: 20,
};
const ORDER: PaletteItem['group'][] = ['recent', 'files', 'drafts', 'actions'];

interface Result {
  item: PaletteItem;
  match: FuzzyMatch;
}

/** The label with the matched characters marked. */
function Marked({ text, indices }: { text: string; indices: number[] }) {
  if (indices.length === 0) return <>{text}</>;
  const marked = new Set(indices);
  return (
    <>
      {Array.from(text).map((c, i) =>
        marked.has(i) ? (
          <mark key={i} className="bg-transparent font-semibold text-ink">
            {c}
          </mark>
        ) : (
          <Fragment key={i}>{c}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * Quick open (⌘P): documents, drafts and actions in one search box, like an editor's command
 * palette. Starting with ">" (or opening it with ⇧⌘P) lists actions only.
 */
export function CommandPalette() {
  const { t } = useTranslation();
  const open = usePaletteStore((s) => s.open);
  const initialQuery = usePaletteStore((s) => s.initialQuery);
  const hide = usePaletteStore((s) => s.hide);
  const sources = usePaletteStore((s) => s.sources);
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery(initialQuery);
      setActive(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialQuery]);

  const actionsOnly = query.startsWith('>');
  const text = actionsOnly ? query.slice(1) : query;

  const results = useMemo(() => {
    const all = Object.values(sources).flat();
    const out: Result[] = [];
    for (const group of ORDER) {
      if (actionsOnly && group !== 'actions') continue;
      // Recent documents only show before typing; then they are found among all documents.
      if (group === 'recent' && text.trim() !== '') continue;
      const found = all
        .filter((item) => item.group === group)
        .flatMap((item): Result[] => {
          const match = item.path
            ? fuzzyMatchPath(text, item.path)
            : (fuzzyMatch(text, item.label) ??
              (item.keywords && fuzzyMatch(text, item.keywords)
                ? { score: 1, indices: [] }
                : null));
          return match ? [{ item, match }] : [];
        });
      if (text.trim() !== '') found.sort((a, b) => b.match.score - a.match.score);
      out.push(...found.slice(0, LIMITS[group]));
    }
    return out;
  }, [sources, text, actionsOnly]);

  const current = Math.min(active, Math.max(0, results.length - 1));

  // Keep the active option in view.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${String(current)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const choose = (result: Result | undefined) => {
    if (!result) return;
    hide();
    result.item.onSelect();
  };

  const optionId = (i: number) => `${id}-option-${String(i)}`;
  const groupTitle = (group: PaletteItem['group']) => t(`palette.group.${group}`);

  return (
    <dialog
      ref={ref}
      aria-label={t('palette.title')}
      onCancel={(e) => {
        e.preventDefault();
        hide();
      }}
      className="mx-auto mb-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="flex items-center gap-3 border-b border-rule px-4">
        <SearchIcon className="shrink-0 text-ink-faint" />
        <input
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={results.length > 0 ? optionId(current) : undefined}
          aria-autocomplete="list"
          aria-label={t('palette.title')}
          placeholder={actionsOnly ? t('palette.placeholderActions') : t('palette.placeholder')}
          value={query}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the only field of a search dialog
          autoFocus
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((current + 1) % Math.max(1, results.length));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((current - 1 + results.length) % Math.max(1, results.length));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(results[current]);
            }
          }}
          className="h-12 min-w-0 flex-1 bg-transparent text-ui text-ink outline-none placeholder:text-ink-faint"
        />
        <kbd className="shrink-0 font-sans text-meta text-ink-faint">Esc</kbd>
      </div>

      {results.length === 0 ? (
        <p className="px-4 py-6 text-ui text-ink-faint">
          {text.trim() ? t('palette.nothing', { query: text.trim() }) : t('palette.empty')}
        </p>
      ) : (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={t('palette.results')}
          className="max-h-[min(60vh,28rem)] overflow-y-auto p-1.5"
        >
          {results.map((result, i) => {
            const { item, match } = result;
            const newGroup = i === 0 || results[i - 1]?.item.group !== item.group;
            // File matches index the whole path; the label is its last part.
            // (a view's label is its own name, shorter than the file name).
            const nameStart = item.path ? item.path.lastIndexOf('/') + 1 : 0;
            const labelIndices = match.indices
              .filter((x) => x >= nameStart && x < nameStart + item.label.length)
              .map((x) => x - nameStart);
            return (
              <Fragment key={item.id}>
                {newGroup && (
                  <li
                    role="presentation"
                    className="px-2.5 pb-1 pt-2.5 text-meta font-semibold text-ink-faint first:pt-1"
                  >
                    {groupTitle(item.group)}
                  </li>
                )}
                {/* Keyboard goes through the search box (combobox + aria-activedescendant). */}
                {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events -- see above */}
                <li
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === current}
                  data-index={i}
                  onMouseMove={() => {
                    if (i !== current) setActive(i);
                  }}
                  onClick={() => {
                    choose(result);
                  }}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-ui ${
                    i === current ? 'bg-paper-sunken text-ink' : 'text-ink-muted'
                  }`}
                >
                  {item.icon && (
                    <span className="flex w-5 shrink-0 justify-center text-ink-muted">
                      {item.icon}
                    </span>
                  )}
                  <span className="min-w-0 truncate">
                    <Marked text={item.label} indices={labelIndices} />
                    {item.detail && (
                      <span className="ml-2 text-meta text-ink-faint">{item.detail}</span>
                    )}
                  </span>
                  <MenuShortcut shortcut={item.shortcut} />
                </li>
              </Fragment>
            );
          })}
        </ul>
      )}

      <p className="border-t border-rule px-4 py-2 text-meta text-ink-faint">{t('palette.hint')}</p>
    </dialog>
  );
}
