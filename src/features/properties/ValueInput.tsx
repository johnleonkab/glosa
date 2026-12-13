import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldType } from '../../core/markdown/schema.ts';
import { CloseIcon } from '../../ui/icons';

interface ValueInputProps {
  /** Accessible name: the property's name (with its group). */
  label: string;
  type: Exclude<FieldType, 'group'> | 'group';
  options: string[];
  value: unknown;
  /** Called when a change is done (blur, Enter, a click), not on every keystroke. */
  onCommit: (value: unknown) => void;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const field =
  'h-7 w-full rounded-sm border border-transparent bg-transparent px-1.5 text-ui text-ink ' +
  'hover:border-rule focus:border-rule-strong focus:bg-paper';

const asText = (value: unknown) =>
  value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);

/** The right control for a property's value: text, number, yes/no, date, options or a list. */
export function ValueInput({ label, type, options, value, onCommit }: ValueInputProps) {
  const { t } = useTranslation();

  if (type === 'boolean') {
    return (
      <label className="flex h-7 items-center gap-2 px-1.5">
        <input
          type="checkbox"
          checked={value === true}
          aria-label={label}
          onChange={(e) => {
            onCommit(e.target.checked);
          }}
          className="accent-ink"
        />
        <span className="text-ink-muted">
          {value === true ? t('properties.yes') : t('properties.no')}
        </span>
      </label>
    );
  }

  if (type === 'list') {
    return <ListInput label={label} options={options} value={value} onCommit={onCommit} />;
  }

  if (options.length > 0) {
    const current = asText(value);
    return (
      <select
        aria-label={label}
        value={current}
        onChange={(e) => {
          onCommit(e.target.value === '' ? null : e.target.value);
        }}
        className={field}
      >
        <option value="">—</option>
        {!options.includes(current) && current !== '' && <option value={current}>{current}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }

  if (
    type === 'date' &&
    (value === null || value === undefined || (typeof value === 'string' && DATE.test(value)))
  ) {
    return (
      <input
        type="date"
        aria-label={label}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => {
          onCommit(e.target.value === '' ? null : e.target.value);
        }}
        className={field}
      />
    );
  }

  return <TextInput label={label} type={type} value={value} onCommit={onCommit} />;
}

/** Text, numbers, links, emails: edited freely, saved on blur or Enter. */
function TextInput(props: {
  label: string;
  type: FieldType;
  value: unknown;
  onCommit: (value: unknown) => void;
}) {
  const { label, type, value, onCommit } = props;
  const initial = asText(value);
  const [draft, setDraft] = useState(initial);
  const [source, setSource] = useState(initial);
  if (initial !== source) {
    setSource(initial);
    setDraft(initial);
  }

  const commit = () => {
    if (draft === initial) return;
    if (draft.trim() === '') {
      onCommit(null);
      return;
    }
    if (type === 'number') {
      const n = Number(draft.replace(',', '.'));
      onCommit(Number.isFinite(n) ? n : draft);
      return;
    }
    onCommit(draft);
  };

  return (
    <input
      type={
        type === 'number' ? 'text' : type === 'url' ? 'url' : type === 'email' ? 'email' : 'text'
      }
      inputMode={type === 'number' ? 'decimal' : undefined}
      aria-label={label}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
        if (e.key === 'Escape') setDraft(initial);
      }}
      className={`${field} ${type === 'number' ? 'tabular-nums' : ''}`}
    />
  );
}

/** A list of short texts, shown as tags. */
function ListInput(props: {
  label: string;
  options: string[];
  value: unknown;
  onCommit: (value: unknown) => void;
}) {
  const { label, options, value, onCommit } = props;
  const { t } = useTranslation();
  const items = Array.isArray(value) ? value.map(asText) : value == null ? [] : [asText(value)];
  const [draft, setDraft] = useState('');

  const add = (item: string) => {
    const clean = item.trim();
    if (clean && !items.includes(clean)) onCommit([...items, clean]);
    setDraft('');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-0.5">
      {items.map((item, i) => (
        <span
          key={`${item}-${i}`}
          className="flex items-center gap-0.5 rounded-sm border border-rule-strong pl-1.5 text-meta leading-5 text-ink-muted"
        >
          {item}
          <button
            type="button"
            aria-label={t('properties.removeItem', { item })}
            onClick={() => {
              onCommit(items.filter((_, j) => j !== i));
            }}
            className="grid size-5 place-items-center rounded-sm hover:bg-paper-sunken hover:text-ink"
          >
            <CloseIcon />
          </button>
        </span>
      ))}
      {options.length > 0 ? (
        <select
          aria-label={t('properties.addItem', { name: label })}
          value=""
          onChange={(e) => {
            add(e.target.value);
          }}
          className="h-6 rounded-sm border border-rule bg-paper px-1 text-meta"
        >
          <option value="">{t('properties.addItemShort')}</option>
          {options
            .filter((o) => !items.includes(o))
            .map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
        </select>
      ) : (
        <input
          aria-label={t('properties.addItem', { name: label })}
          placeholder={t('properties.addItemShort')}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onBlur={() => {
            add(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(draft);
            }
            if (e.key === 'Backspace' && draft === '' && items.length > 0) {
              onCommit(items.slice(0, -1));
            }
          }}
          className="h-6 min-w-24 flex-1 rounded-sm border border-transparent bg-transparent px-1 text-meta hover:border-rule focus:border-rule-strong focus:bg-paper"
        />
      )}
    </div>
  );
}
