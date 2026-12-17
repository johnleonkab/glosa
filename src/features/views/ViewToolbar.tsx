import { useTranslation } from 'react-i18next';
import {
  FILE_FOLDER,
  FILE_NAME,
  FILTER_OPS,
  UNARY_OPS,
  type FilterOp,
  type FilterValue,
  type ViewDef,
} from '../../core/views/view.ts';
import { Button } from '../../ui/Button';
import { CloseIcon, FilterIcon, PlusIcon, PropertiesIcon, SortIcon } from '../../ui/icons';
import { Combobox } from '../../ui/Combobox';
import { Popover } from '../../ui/Popover';
import { Select } from '../../ui/Select';
import { defaultShown, groupable, usePropertyLabel } from './labels';
import type { PropertyKind } from './useViewData';

const control =
  'h-8 min-w-0 rounded-sm border border-rule-strong bg-paper px-2.5 text-ui text-ink hover:border-ink-faint';

interface ToolbarProps {
  view: ViewDef;
  /** Every property that can be shown, filtered or sorted by (file.* first). */
  properties: string[];
  kindOf: (property: string) => PropertyKind | null;
  /** Values the documents have for a property, offered while typing a filter. */
  suggestions: (property: string) => string[];
  onChange: (view: ViewDef) => void;
}

/** Filters, order and shown properties of the open view. Changes are unsaved until saved. */
export function ViewToolbar(props: ToolbarProps) {
  const { view } = props;
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-0.5">
      <Popover
        label={t('views.filters')}
        active={view.filters.length > 0}
        align="end"
        trigger={
          <>
            <FilterIcon />
            <span className="hidden sm:inline">{t('views.filter')}</span>
            {view.filters.length > 0 && <span className="tabular-nums">{view.filters.length}</span>}
          </>
        }
      >
        <FilterPanel {...props} />
      </Popover>
      <Popover
        label={t('views.order')}
        active={view.sort.length > 0}
        align="end"
        trigger={
          <>
            <SortIcon />
            <span className="hidden sm:inline">{t('views.sort')}</span>
            {view.sort.length > 0 && <span className="tabular-nums">{view.sort.length}</span>}
          </>
        }
      >
        <SortPanel {...props} />
      </Popover>
      <Popover
        label={t('views.shown')}
        align="end"
        trigger={
          <>
            <PropertiesIcon />
            <span className="hidden sm:inline">{t('views.properties')}</span>
          </>
        }
      >
        <PropertiesPanel {...props} />
      </Popover>
    </div>
  );
}

function PropertySelect(props: {
  label: string;
  value: string;
  properties: string[];
  onChange: (property: string) => void;
  /** Adds a "none" choice with this text. */
  none?: string;
  className?: string;
}) {
  const label = usePropertyLabel();
  const values = [
    ...(props.none !== undefined ? [''] : []),
    ...(!props.properties.includes(props.value) && props.value !== '' ? [props.value] : []),
    ...props.properties,
  ];
  return (
    <Select
      label={props.label}
      value={props.value}
      options={values.map((v) => ({ value: v, label: v === '' ? (props.none ?? '') : label(v) }))}
      onChange={props.onChange}
      className={props.className ?? ''}
    />
  );
}

function FilterPanel({ view, properties, kindOf, suggestions, onChange }: ToolbarProps) {
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const set = (i: number, change: Partial<ViewDef['filters'][number]>) => {
    onChange({
      ...view,
      filters: view.filters.map((f, j) => (j === i ? { ...f, ...change } : f)),
    });
  };
  return (
    <div>
      {view.filters.length === 0 ? (
        <p className="text-ui text-ink-faint">{t('views.noFilters')}</p>
      ) : (
        <ul className="space-y-2">
          {view.filters.map((filter, i) => {
            const kind = kindOf(filter.property);
            const name = label(filter.property);
            return (
              <li key={i} className="flex items-center gap-1.5">
                <PropertySelect
                  label={t('views.filterProperty', { n: i + 1 })}
                  value={filter.property}
                  properties={properties}
                  onChange={(property) => {
                    set(i, { property });
                  }}
                  className="w-32 shrink-0"
                />
                <Select<FilterOp>
                  label={t('views.filterOp', { name })}
                  value={filter.op}
                  options={FILTER_OPS.map((op) => ({ value: op, label: t(`views.op.${op}`) }))}
                  onChange={(op) => {
                    set(i, { op });
                  }}
                  // Without a value to type, the condition takes the rest of the row.
                  className={UNARY_OPS.has(filter.op) ? 'flex-1' : 'w-40 shrink-0'}
                />
                {!UNARY_OPS.has(filter.op) && (
                  <FilterValueInput
                    label={t('views.filterValue', { name })}
                    kind={kind}
                    suggestions={suggestions(filter.property)}
                    value={filter.value}
                    onChange={(value) => {
                      const { property, op } = filter;
                      onChange({
                        ...view,
                        filters: view.filters.map((f, j) =>
                          j !== i
                            ? f
                            : value === undefined
                              ? { property, op }
                              : { property, op, value },
                        ),
                      });
                    }}
                  />
                )}
                <button
                  type="button"
                  aria-label={t('views.removeFilter', { name })}
                  onClick={() => {
                    onChange({ ...view, filters: view.filters.filter((_, j) => j !== i) });
                  }}
                  className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink"
                >
                  <CloseIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Button
        variant="quiet"
        size="xs"
        className="mt-2"
        disabled={properties.length === 0}
        onClick={() => {
          const property =
            properties.find((p) => p !== FILE_NAME && p !== FILE_FOLDER) ?? FILE_NAME;
          onChange({ ...view, filters: [...view.filters, { property, op: 'is' }] });
        }}
      >
        <PlusIcon />
        {t('views.addFilter')}
      </Button>
    </div>
  );
}

function FilterValueInput(props: {
  label: string;
  kind: PropertyKind | null;
  suggestions: string[];
  value: FilterValue | undefined;
  onChange: (value: FilterValue | undefined) => void;
}) {
  const { t } = useTranslation();
  const { kind, value, onChange } = props;
  const text = value === undefined ? '' : String(value);
  if (kind?.type === 'boolean') {
    return (
      <Select
        label={props.label}
        value={text}
        options={[
          { value: '', label: '—' },
          { value: 'true', label: t('properties.yes') },
          { value: 'false', label: t('properties.no') },
        ]}
        onChange={(v) => {
          onChange(v === '' ? undefined : v === 'true');
        }}
        className="flex-1"
      />
    );
  }
  if (kind && kind.options.length > 0) {
    return (
      <Select
        label={props.label}
        value={text}
        options={[{ value: '', label: '—' }, ...kind.options.map((o) => ({ value: o, label: o }))]}
        onChange={(v) => {
          onChange(v === '' ? undefined : v);
        }}
        className="flex-1"
      />
    );
  }
  const commit = (raw: string) => {
    if (raw === '') onChange(undefined);
    else if (kind?.type === 'number' && Number.isFinite(Number(raw))) onChange(Number(raw));
    else onChange(raw);
  };
  if (kind?.type === 'date') {
    return (
      <input
        aria-label={props.label}
        type="date"
        value={text}
        onChange={(e) => {
          commit(e.target.value);
        }}
        className={`${control} w-0 flex-1`}
      />
    );
  }
  return (
    <Combobox
      label={props.label}
      value={text}
      options={props.suggestions}
      inputMode={kind?.type === 'number' ? 'decimal' : undefined}
      onChange={commit}
      className={`${control} w-full`}
    />
  );
}

function SortPanel({ view, properties, onChange }: ToolbarProps) {
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const set = (i: number, change: Partial<ViewDef['sort'][number]>) => {
    onChange({ ...view, sort: view.sort.map((s, j) => (j === i ? { ...s, ...change } : s)) });
  };
  return (
    <div>
      {view.sort.length === 0 ? (
        <p className="text-ui text-ink-faint">{t('views.noSort')}</p>
      ) : (
        <ol className="space-y-2">
          {view.sort.map((rule, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <PropertySelect
                label={t('views.sortProperty', { n: i + 1 })}
                value={rule.property}
                properties={properties}
                onChange={(property) => {
                  set(i, { property });
                }}
                className="flex-1"
              />
              <Select<'asc' | 'desc'>
                label={t('views.sortDirection', { name: label(rule.property) })}
                value={rule.direction}
                options={[
                  { value: 'asc', label: t('views.asc') },
                  { value: 'desc', label: t('views.desc') },
                ]}
                onChange={(direction) => {
                  set(i, { direction });
                }}
                className="w-36 shrink-0"
              />
              <button
                type="button"
                aria-label={t('views.removeSort', { name: label(rule.property) })}
                onClick={() => {
                  onChange({ ...view, sort: view.sort.filter((_, j) => j !== i) });
                }}
                className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink"
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ol>
      )}
      <Button
        variant="quiet"
        size="xs"
        className="mt-2"
        onClick={() => {
          const used = new Set(view.sort.map((s) => s.property));
          const property = properties.find((p) => !used.has(p)) ?? FILE_NAME;
          onChange({ ...view, sort: [...view.sort, { property, direction: 'asc' }] });
        }}
      >
        <PlusIcon />
        {t('views.addSort')}
      </Button>
    </div>
  );
}

function PropertiesPanel({ view, properties, kindOf, onChange }: ToolbarProps) {
  const { t } = useTranslation();
  const label = usePropertyLabel();
  const shown = view.properties ?? defaultShown(view, properties);
  const toggle = (property: string, on: boolean) => {
    const next = on
      ? properties.filter((p) => p === property || shown.includes(p))
      : shown.filter((p) => p !== property);
    onChange({ ...view, properties: next });
  };
  const board = view.layout === 'board';
  return (
    <div>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="shrink-0 text-ui text-ink-muted">
          {board ? t('views.columnsBy') : t('views.groupBy')}
        </span>
        <PropertySelect
          label={board ? t('views.columnsBy') : t('views.groupBy')}
          value={view.group ?? ''}
          properties={board ? groupable(properties, kindOf) : properties}
          none={board ? t('views.chooseColumns') : t('views.noGroup')}
          onChange={(group) => {
            onChange({ ...view, group: group || null, order: [] });
          }}
          className="flex-1"
        />
      </div>
      <fieldset className="mt-4 border-t border-rule pt-3">
        <legend className="sr-only">{board ? t('views.onCards') : t('views.columns')}</legend>
        <p aria-hidden="true" className="px-1 text-meta font-semibold text-ink-muted">
          {board ? t('views.onCards') : t('views.columns')}
        </p>
        <ul className="-mx-1 mt-1.5 max-h-72 space-y-px overflow-y-auto">
          {properties.map((p) => (
            <li key={p}>
              <label className="flex h-9 cursor-pointer items-center gap-3 rounded-sm px-2 text-ui text-ink hover:bg-paper-sunken">
                <input
                  type="checkbox"
                  checked={shown.includes(p)}
                  onChange={(e) => {
                    toggle(p, e.target.checked);
                  }}
                  className="accent-ink"
                />
                {label(p)}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}
