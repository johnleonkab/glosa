import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FILE_NAME,
  groupRows,
  moveKey,
  orderGroups,
  textOf,
  valueOf,
  type ViewDef,
} from '../../core/views/view.ts';
import { dropBefore } from '../../core/order.ts';
import { MoreIcon, PlusIcon } from '../../ui/icons';
import { MenuButton } from '../../ui/MenuButton';
import { usePropertyLabel } from './labels';
import type { PropertyKind, ViewRow } from './useViewData';

interface ViewBoardProps {
  view: ViewDef & { group: string };
  rows: ViewRow[];
  /** What each card shows besides its title. */
  shown: string[];
  kind: PropertyKind;
  changed: (path: string, property: string) => boolean;
  groupLabel: (property: string, key: string) => string;
  /** Puts a document in a column: sets the property to that column's value. */
  onMove: (row: ViewRow, key: string) => void;
  onOpen: (path: string) => void;
  /** Creates a document in a column (null: creating isn't possible here). */
  onCreate: ((key: string) => void) | null;
  /** New order of the columns, by value. */
  onReorder: (keys: string[]) => void;
}

/** A card's title: its `title` property when it has one, otherwise the file's name. */
function titleOf(row: ViewRow): string {
  const title = valueOf(row, 'title');
  return typeof title === 'string' && title.trim() ? title : textOf(valueOf(row, FILE_NAME));
}

/**
 * A view as a board: one column per value of a property, a card per document. Dragging a card
 * to another column (or "Move to…" from the keyboard) changes that property.
 */
export function ViewBoard(props: ViewBoardProps) {
  const { view, rows, shown, kind, changed, groupLabel, onMove, onOpen, onCreate, onReorder } =
    props;
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const known =
    kind.type === 'boolean' ? ['true', 'false'] : kind.options.length > 0 ? kind.options : [];
  const columns = orderGroups(
    groupRows(rows, view.group, known).filter(
      // The "no value" column shows only when something has no value.
      (c) => c.key !== '' || c.rows.length > 0,
    ),
    view.order,
  );
  const keys = columns.map((c) => c.key);
  /** A card being dragged (its path), or a column (its value). */
  const [dragging, setDragging] = useState<string | null>(null);
  const [draggingColumn, setDraggingColumn] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  /** Puts a column where another one is: after it when moving right, before it when left. */
  const placeColumn = (key: string, target: string) => {
    const before = dropBefore(keys, key, target);
    if (before !== undefined) onReorder(moveKey(keys, key, before));
  };

  return (
    <div className="flex min-h-full items-start gap-3">
      {columns.map((column) => {
        const name = groupLabel(view.group, column.key);
        return (
          <section
            key={column.key || '\u0000'}
            aria-label={t('views.column', { name, count: column.rows.length })}
            onDragOver={(e) => {
              if (dragging === null && draggingColumn === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over !== column.key) setOver(column.key);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggingColumn !== null) {
                placeColumn(draggingColumn, column.key);
                setDraggingColumn(null);
                setOver(null);
                return;
              }
              const row = rows.find((r) => r.path === dragging);
              setDragging(null);
              setOver(null);
              if (row && valueKey(row, view.group) !== column.key) onMove(row, column.key);
            }}
            className={`flex w-72 shrink-0 flex-col rounded-lg border p-1.5 transition-colors duration-100 ${
              over === column.key && (dragging !== null || draggingColumn !== null)
                ? 'border-lapis bg-paper-sunken'
                : 'border-transparent bg-paper-sunken/60'
            } ${draggingColumn === column.key ? 'opacity-50' : ''}`}
          >
            {/* Dragging the column's name reorders the columns; the menu does it from the keyboard. */}
            <div
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', name);
                setDraggingColumn(column.key);
              }}
              onDragEnd={() => {
                setDraggingColumn(null);
                setOver(null);
              }}
              className="group/head flex cursor-grab items-center gap-2 pb-1 pl-1.5 pt-0.5 active:cursor-grabbing"
            >
              <h3 className="flex min-w-0 flex-1 items-baseline gap-2 text-meta font-semibold text-ink-muted">
                <span className="truncate">{name}</span>
                <span className="font-normal tabular-nums text-ink-faint">
                  {column.rows.length}
                </span>
              </h3>
              {columns.length > 1 && (
                <MenuButton
                  label={t('views.columnMenu', { name })}
                  items={[
                    ...(keys.indexOf(column.key) > 0
                      ? [
                          {
                            id: 'left',
                            label: t('views.moveLeft'),
                            onSelect: () => {
                              const i = keys.indexOf(column.key);
                              onReorder(moveKey(keys, column.key, keys[i - 1] ?? null));
                            },
                          },
                        ]
                      : []),
                    ...(keys.indexOf(column.key) < keys.length - 1
                      ? [
                          {
                            id: 'right',
                            label: t('views.moveRight'),
                            onSelect: () => {
                              const i = keys.indexOf(column.key);
                              onReorder(moveKey(keys, column.key, keys[i + 2] ?? null));
                            },
                          },
                        ]
                      : []),
                  ]}
                  className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-faint opacity-0 hover:bg-paper hover:text-ink focus-visible:opacity-100 group-hover/head:opacity-100 aria-expanded:opacity-100"
                >
                  <MoreIcon />
                </MenuButton>
              )}
            </div>
            <ul className="flex flex-col gap-1.5">
              {column.rows.map((row) => {
                const moved = changed(row.path, view.group);
                const others = columns.filter((c) => c.key !== column.key);
                return (
                  <li
                    key={row.path}
                    draggable={row.data !== null}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', row.path);
                      setDragging(row.path);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                    data-motion=""
                    className={`group/card relative rounded-sm border bg-paper-raised px-2.5 py-2 shadow-[0_1px_0_var(--color-rule)] ${
                      moved ? 'motion-pop-in border-rubric/50' : 'border-rule'
                    } ${dragging === row.path ? 'opacity-50' : ''} ${
                      row.data !== null ? 'cursor-grab active:cursor-grabbing' : ''
                    }`}
                  >
                    <div className="flex items-start gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onOpen(row.path);
                        }}
                        className="min-w-0 flex-1 rounded-sm text-left font-serif text-body leading-snug text-ink hover:underline hover:decoration-rule-strong hover:underline-offset-4"
                      >
                        {titleOf(row)}
                      </button>
                      {row.data !== null && others.length > 0 && (
                        <MenuButton
                          label={t('views.moveTo', { name: titleOf(row) })}
                          items={others.map((c) => ({
                            id: c.key || '\u0000',
                            label: groupLabel(view.group, c.key),
                            onSelect: () => {
                              onMove(row, c.key);
                            },
                          }))}
                          className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-faint opacity-0 hover:bg-paper-sunken hover:text-ink focus-visible:opacity-100 group-hover/card:opacity-100 aria-expanded:opacity-100"
                        >
                          <MoreIcon />
                        </MenuButton>
                      )}
                    </div>
                    {shown.length > 0 && row.data !== null && (
                      <dl className="mt-1 space-y-0.5 text-meta">
                        {shown.map((p) => {
                          const text = textOf(valueOf(row, p));
                          if (!text) return null;
                          return (
                            <div key={p} className="flex gap-1.5">
                              <dt className="shrink-0 text-ink-faint">{label(p)}</dt>
                              <dd
                                className={`min-w-0 truncate ${changed(row.path, p) ? 'text-rubric' : 'text-ink-muted'}`}
                              >
                                {text}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    )}
                    {row.data === null && (
                      <p className="mt-1 text-meta text-ink-faint">
                        {row.document.text === undefined ? '…' : t('views.unreadable')}
                      </p>
                    )}
                    {moved && <span className="sr-only">{t('views.changedCard')}</span>}
                  </li>
                );
              })}
            </ul>
            {onCreate && (
              <button
                type="button"
                onClick={() => {
                  onCreate(column.key);
                }}
                className="mt-1.5 flex h-7 items-center gap-1.5 rounded-sm px-1.5 text-ui text-ink-faint hover:bg-paper hover:text-ink"
              >
                <PlusIcon />
                {t('views.newInColumn')}
                <span className="sr-only">{name}</span>
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function valueKey(row: ViewRow, property: string): string {
  const value = valueOf(row, property);
  return value === null || value === undefined || value === '' ? '' : textOf(value);
}
