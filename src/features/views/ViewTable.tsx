import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FILE_FOLDER,
  FILE_NAME,
  groupRows,
  textOf,
  valueOf,
  type Group,
  type ViewDef,
} from '../../core/views/view.ts';
import { ValueInput } from '../properties/ValueInput';
import { usePropertyLabel } from './labels';
import type { PropertyKind, ViewRow } from './useViewData';

interface ViewTableProps {
  view: ViewDef;
  rows: ViewRow[];
  columns: string[];
  kindOf: (property: string) => PropertyKind | null;
  /** True when this document's property has a change that isn't saved yet. */
  changed: (path: string, property: string) => boolean;
  groupLabel: (property: string, key: string) => string;
  onEdit: (row: ViewRow, property: string, value: unknown) => void;
  onOpen: (path: string) => void;
  /** Clicking a column's name sorts by it (ascending, descending, then not at all). */
  onSort: (property: string) => void;
}

/** A view as a table: one row per document, one column per property, cells edited in place. */
export function ViewTable(props: ViewTableProps) {
  const { view, rows, columns, kindOf, changed, groupLabel, onEdit, onOpen, onSort } = props;
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const groups: Group<ViewRow>[] = view.group
    ? groupRows(rows, view.group).filter((g) => g.rows.length > 0)
    : [{ key: '', rows }];
  const primary = view.sort[0];

  return (
    <table className="w-full min-w-max border-separate border-spacing-0 text-ui">
      <thead>
        <tr>
          {columns.map((column) => {
            const sorted = primary?.property === column ? primary.direction : null;
            return (
              <th
                key={column}
                scope="col"
                aria-sort={
                  sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                }
                className="sticky top-0 z-10 border-b border-rule bg-paper px-1 py-1 text-left font-normal"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSort(column);
                  }}
                  title={t('views.sortBy', { name: label(column) })}
                  className="flex h-7 max-w-64 items-center gap-1 rounded-sm px-1.5 text-meta font-semibold text-ink-muted hover:bg-paper-sunken hover:text-ink"
                >
                  <span className="truncate">{label(column)}</span>
                  {sorted && <span aria-hidden="true">{sorted === 'asc' ? '↑' : '↓'}</span>}
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {groups.map((group) => (
          <Fragment key={group.key || '\u0000'}>
            {view.group && (
              <tr>
                <th
                  scope="colgroup"
                  colSpan={columns.length}
                  className="border-b border-rule px-2.5 pb-1 pt-4 text-left text-meta font-semibold text-ink-muted"
                >
                  {groupLabel(view.group, group.key)}
                  <span className="ml-2 font-normal text-ink-faint tabular-nums">
                    {group.rows.length}
                  </span>
                </th>
              </tr>
            )}
            {group.rows.map((row) => (
              <tr key={row.path} className="group/row hover:bg-paper-sunken/60">
                {columns.map((column) => (
                  <Cell
                    key={column}
                    row={row}
                    column={column}
                    kind={kindOf(column)}
                    changed={changed(row.path, column)}
                    onEdit={onEdit}
                    onOpen={onOpen}
                  />
                ))}
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function Cell(props: {
  row: ViewRow;
  column: string;
  kind: PropertyKind | null;
  changed: boolean;
  onEdit: ViewTableProps['onEdit'];
  onOpen: ViewTableProps['onOpen'];
}) {
  const { row, column, kind, changed, onEdit, onOpen } = props;
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const value = valueOf(row, column);
  const base = 'border-b border-rule px-1 py-0.5 align-top';
  // Unsaved changes are marked in correction red, like everywhere else.
  const mark = changed ? 'shadow-[inset_2px_0_0_var(--color-rubric)]' : '';

  if (column === FILE_NAME) {
    return (
      <th scope="row" className={`${base} text-left font-normal`}>
        <button
          type="button"
          onClick={() => {
            onOpen(row.path);
          }}
          className="flex h-7 max-w-80 items-center rounded-sm px-1.5 font-serif text-body text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink"
        >
          <span className="truncate">{textOf(value)}</span>
        </button>
      </th>
    );
  }
  if (column === FILE_FOLDER || !kind) {
    return (
      <td className={`${base} px-2.5 leading-7 text-ink-muted`}>
        <span className="block max-w-64 truncate">{textOf(value) || '—'}</span>
      </td>
    );
  }
  if (row.data === null) {
    return (
      <td className={`${base} px-2.5 leading-7 text-ink-faint`}>
        {row.document.text === undefined ? '…' : t('views.unreadable')}
      </td>
    );
  }
  if (kind.type === 'group') {
    return (
      <td className={`${base} px-2.5 leading-7 text-ink-muted`}>
        <span className="block max-w-64 truncate">{textOf(value) || '—'}</span>
      </td>
    );
  }
  return (
    <td className={`${base} ${mark} min-w-36 max-w-80`}>
      <ValueInput
        label={`${label(column)} · ${textOf(valueOf(row, FILE_NAME))}`}
        type={kind.type}
        options={kind.options}
        value={value}
        onCommit={(next) => {
          onEdit(row, column, next);
        }}
      />
    </td>
  );
}
