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
import { defaultShown, groupable, usePropertyLabel } from './labels';
import type { PropertyKind } from './useViewData';

const control = 'h-7 min-w-0 rounded-sm border border-rule-strong bg-paper px-1.5 text-ui text-ink';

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
}) {
  const label = usePropertyLabel();
  return (
    <select
      aria-label={props.label}
      value={props.value}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
      className={control}
    >
      {props.none !== undefined && <option value="">{props.none}</option>}
      {!props.properties.includes(props.value) && props.value !== '' && (
        <option value={props.value}>{label(props.value)}</option>
      )}
      {props.properties.map((p) => (
        <option key={p} value={p}>
          {label(p)}
        </option>
      ))}
    </select>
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
                />
                <select
                  aria-label={t('views.filterOp', { name })}
                  value={filter.op}
                  onChange={(e) => {
                    set(i, { op: e.target.value as FilterOp });
                  }}
                  className={`${control} w-36 shrink-0`}
                >
                  {FILTER_OPS.map((op) => (
                    <option key={op} value={op}>
                      {t(`views.op.${op}`)}
                    </option>
                  ))}
                </select>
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
      <select
        aria-label={props.label}
        value={text}
        onChange={(e) => {
          onChange(e.target.value === '' ? undefined : e.target.value === 'true');
        }}
        className={control}
      >
        <option value="">—</option>
        <option value="true">{t('properties.yes')}</option>
        <option value="false">{t('properties.no')}</option>
      </select>
    );
  }
  if (kind && kind.options.length > 0) {
    return (
      <select
        aria-label={props.label}
        value={text}
        onChange={(e) => {
          onChange(e.target.value === '' ? undefined : e.target.value);
        }}
        className={control}
      >
        <option value="">—</option>
        {kind.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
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
              />
              <select
                aria-label={t('views.sortDirection', { name: label(rule.property) })}
                value={rule.direction}
                onChange={(e) => {
                  set(i, { direction: e.target.value === 'desc' ? 'desc' : 'asc' });
                }}
                className={control}
              >
                <option value="asc">{t('views.asc')}</option>
                <option value="desc">{t('views.desc')}</option>
              </select>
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
      <label className="flex items-center gap-2 text-ui text-ink-muted">
        <span className="shrink-0">{board ? t('views.columnsBy') : t('views.groupBy')}</span>
        <PropertySelect
          label={board ? t('views.columnsBy') : t('views.groupBy')}
          value={view.group ?? ''}
          properties={board ? groupable(properties, kindOf) : properties}
          none={board ? t('views.chooseColumns') : t('views.noGroup')}
          onChange={(group) => {
            onChange({ ...view, group: group || null, order: [] });
          }}
        />
      </label>
      <fieldset className="mt-3">
        <legend className="text-meta font-semibold text-ink-muted">
          {board ? t('views.onCards') : t('views.columns')}
        </legend>
        <ul className="mt-1 max-h-64 overflow-y-auto">
          {properties.map((p) => (
            <li key={p}>
              <label className="flex h-7 items-center gap-2 rounded-sm px-1 text-ui text-ink hover:bg-paper-sunken">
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
