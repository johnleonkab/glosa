import { useId, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  editFrontmatter,
  FrontmatterError,
  frontmatterYaml,
  type FrontmatterEdit,
} from '../../core/markdown/frontmatter.ts';
import {
  readFrontmatterProperties,
  toPropertyValue,
  type PropertyValue,
} from '../../core/markdown/properties.ts';
import {
  fillMissing,
  startValue,
  validate,
  type FieldType,
  type Issue,
  type SchemaField,
} from '../../core/markdown/schema.ts';
import { Button } from '../../ui/Button';
import { CloseIcon, PlusIcon } from '../../ui/icons';
import { Notice } from '../../ui/Notice';
import type { FolderSchema } from '../properties/useFolderSchema';
import { ValueInput } from '../properties/ValueInput';

interface DocumentPropertiesProps {
  /** The frontmatter block, verbatim; null when the document has none. */
  frontmatter: string | null;
  /** The folder's properties format, if any. */
  schema: FolderSchema;
  onChange: (next: string | null) => void;
  onOpenFormat: (path: string) => void;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const keyOf = (path: readonly string[]) => path.join('\u0000');

/** Types offered when adding a property without a folder format. */
const FREE_TYPES: FieldType[] = ['text', 'number', 'boolean', 'date', 'list', 'group'];

const FREE_START: Record<string, unknown> = {
  text: null,
  number: null,
  boolean: false,
  list: [],
  group: {},
};

/** The kind of control a value gets when no format says what it is. */
function inferredType(value: unknown): FieldType | null {
  const v = toPropertyValue(value);
  switch (v.kind) {
    case 'empty':
    case 'text':
      return 'text';
    case 'url':
      return 'url';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'date':
      return v.hasTime ? 'datetime' : 'date';
    case 'list':
      return Array.isArray(value) && value.every((i) => typeof i === 'string') ? 'list' : null;
    case 'object':
      return 'group';
  }
}

/**
 * The document's properties (YAML frontmatter), editable. In a folder with a properties format,
 * only values change and anything that doesn't follow the format is pointed out, with fixes.
 * Without one, properties can be added, renamed and removed freely, nested in groups.
 */
export function DocumentProperties(props: DocumentPropertiesProps) {
  const { frontmatter, schema, onChange, onOpenFormat } = props;
  const { t } = useTranslation();
  const headingId = useId();
  const parsed = useMemo(() => readFrontmatterProperties(frontmatter), [frontmatter]);
  const [yaml, setYaml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const format = schema.status === 'ok' ? schema.schema : null;

  const edit = (edits: FrontmatterEdit[]) => {
    try {
      onChange(editFrontmatter(frontmatter, edits));
      setError(null);
      return true;
    } catch (e) {
      setError(t(`properties.error.${e instanceof FrontmatterError ? e.reason : 'invalid'}`));
      return false;
    }
  };

  const data = parsed.status === 'ok' ? parsed.data : null;
  const issues = format && data ? validate(format, data) : [];
  const byPath = new Map(issues.map((i) => [keyOf(i.path), i]));

  // A document without properties, in a folder without a format, only offers to add some.
  if (frontmatter === null && !format && yaml === null) {
    return (
      <div className="mx-auto mt-6 max-w-[68ch] px-6">
        <AddProperty
          compact
          existing={[]}
          onAdd={(key, value) => edit([{ kind: 'set', path: [key], value }])}
        />
      </div>
    );
  }

  const counts = {
    missing: issues.filter((i) => i.kind === 'missing').length,
    extra: issues.filter((i) => i.kind === 'extra').length,
    wrong: issues.filter((i) => i.kind === 'type' || i.kind === 'option' || i.kind === 'empty')
      .length,
  };

  return (
    <section aria-labelledby={headingId} className="mx-auto mt-8 max-w-[68ch] px-6 text-ui">
      <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-1.5">
        <h2 id={headingId} className="text-meta font-semibold text-ink-muted">
          {t('properties.title')}
        </h2>
        <div className="flex items-baseline gap-3">
          {schema.status !== 'none' && schema.status !== 'loading' && (
            <button
              type="button"
              onClick={() => {
                onOpenFormat(schema.path);
              }}
              className="rounded-sm px-1 text-meta text-lapis hover:underline"
            >
              {t('properties.folderFormat')}
            </button>
          )}
          {parsed.status !== 'unsupported' && (
            <button
              type="button"
              aria-pressed={yaml !== null}
              onClick={() => {
                setError(null);
                setYaml(yaml === null ? frontmatterYaml(frontmatter) : null);
              }}
              className="rounded-sm px-1 text-meta text-ink-faint hover:text-ink"
            >
              {yaml === null ? t('properties.editSource') : t('properties.showProperties')}
            </button>
          )}
        </div>
      </div>

      {schema.status === 'invalid' && (
        <div className="mt-3">
          <Notice tone="change">{t('properties.formatInvalid')}</Notice>
        </div>
      )}
      {parsed.status === 'invalid' && yaml === null && (
        <div className="mt-3">
          <Notice tone="change">{t('properties.invalid')}</Notice>
        </div>
      )}
      {format && issues.length > 0 && yaml === null && (
        <div className="mt-3">
          <Notice
            tone="change"
            action={
              counts.missing > 0 && data ? (
                <Button
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => edit(fillMissing(format, data))}
                >
                  {t('properties.fillMissing')}
                </Button>
              ) : undefined
            }
          >
            {t('properties.issues', {
              details: [
                counts.missing > 0
                  ? t('properties.count.missing', { count: counts.missing })
                  : null,
                counts.extra > 0 ? t('properties.count.extra', { count: counts.extra }) : null,
                counts.wrong > 0 ? t('properties.count.wrong', { count: counts.wrong }) : null,
              ]
                .filter(Boolean)
                .join(' · '),
            })}
          </Notice>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="change">{error}</Notice>
        </div>
      )}

      {yaml !== null ? (
        <div className="mt-3 space-y-2">
          <label className="sr-only" htmlFor={`${headingId}-yaml`}>
            {t('properties.sourceLabel')}
          </label>
          <textarea
            id={`${headingId}-yaml`}
            value={yaml}
            onChange={(e) => {
              setYaml(e.target.value);
            }}
            rows={Math.min(20, Math.max(4, yaml.split('\n').length + 1))}
            spellCheck={false}
            className="w-full rounded-sm border border-rule-strong bg-paper p-3 font-mono text-meta leading-relaxed text-ink"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="quiet"
              onClick={() => {
                setYaml(null);
                setError(null);
              }}
            >
              {t('properties.cancel')}
            </Button>
            <Button
              variant="outline"
              className="h-8 px-3"
              onClick={() => {
                if (edit([{ kind: 'replace', yaml }])) setYaml(null);
              }}
            >
              {t('properties.apply')}
            </Button>
          </div>
        </div>
      ) : parsed.status !== 'ok' || !data ? (
        <pre className="mt-3 overflow-x-auto font-mono text-meta leading-relaxed text-ink-muted">
          {(frontmatter ?? '').trim()}
        </pre>
      ) : (
        <Rows path={[]} fields={format?.fields ?? null} data={data} issues={byPath} edit={edit} />
      )}
    </section>
  );
}

interface RowsProps {
  path: string[];
  /** The format's properties at this level; null without a format. */
  fields: SchemaField[] | null;
  data: Record<string, unknown>;
  issues: Map<string, Issue>;
  edit: (edits: FrontmatterEdit[]) => boolean;
}

function Rows({ path, fields, data, issues, edit }: RowsProps) {
  const { t } = useTranslation();
  const extras = fields ? Object.keys(data).filter((k) => !fields.some((f) => f.key === k)) : [];
  const missing = fields ? fields.filter((f) => !(f.key in data)) : [];

  return (
    <div>
      <dl className="mt-1 grid grid-cols-[minmax(6rem,max-content)_1fr] gap-x-6">
        {fields
          ? fields.map((field) => {
              const at = [...path, field.key];
              const present = field.key in data;
              const issue = issues.get(keyOf(at));
              const value = data[field.key];
              return (
                <Row
                  key={field.key}
                  label={field.title ?? field.key}
                  issue={issue && issue.kind !== 'missing' ? issue : undefined}
                >
                  {!present ? (
                    <span className="flex items-center gap-2 text-ink-faint">
                      {t('properties.missing')}
                      <Button
                        variant="quiet"
                        className="h-7 px-2"
                        onClick={() => edit([{ kind: 'set', path: at, value: startValue(field) }])}
                      >
                        {t('properties.add')}
                      </Button>
                    </span>
                  ) : field.type === 'group' ? (
                    <div className="border-l border-rule pl-3">
                      <Rows
                        path={at}
                        fields={field.fields}
                        data={isRecord(value) ? value : {}}
                        issues={issues}
                        edit={edit}
                      />
                    </div>
                  ) : (
                    <ValueInput
                      label={at.join(' › ')}
                      type={field.type}
                      options={field.options}
                      value={value}
                      onCommit={(next) => edit([{ kind: 'set', path: at, value: next }])}
                    />
                  )}
                </Row>
              );
            })
          : Object.entries(data).map(([key, value]) => {
              const at = [...path, key];
              const type = inferredType(value);
              return (
                <Row
                  key={key}
                  label={
                    <KeyName
                      name={key}
                      taken={Object.keys(data)}
                      onRename={(to) => edit([{ kind: 'rename', path: at, to }])}
                    />
                  }
                  remove={() => edit([{ kind: 'delete', path: at }])}
                  removeLabel={t('properties.remove', { name: key })}
                >
                  {type === 'group' && isRecord(value) ? (
                    <div className="border-l border-rule pl-3">
                      <Rows path={at} fields={null} data={value} issues={issues} edit={edit} />
                    </div>
                  ) : type === null ? (
                    <span className="text-ink-muted">
                      <ReadOnly value={toPropertyValue(value)} />{' '}
                      <span className="text-meta text-ink-faint">{t('properties.complex')}</span>
                    </span>
                  ) : (
                    <ValueInput
                      label={at.join(' › ')}
                      type={type}
                      options={[]}
                      value={value}
                      onCommit={(next) => edit([{ kind: 'set', path: at, value: next }])}
                    />
                  )}
                </Row>
              );
            })}

        {extras.map((key) => {
          const at = [...path, key];
          return (
            <Row key={key} label={key} issue={{ path: at, kind: 'extra' }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-ink-muted">
                  <ReadOnly value={toPropertyValue(data[key])} />
                </span>
                {missing.length > 0 && (
                  <select
                    aria-label={t('properties.renameTo', { name: key })}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) edit([{ kind: 'rename', path: at, to: e.target.value }]);
                    }}
                    className="h-7 rounded-sm border border-rule-strong bg-paper px-1 text-meta"
                  >
                    <option value="">{t('properties.isActually')}</option>
                    {missing.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.title ?? f.key}
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  variant="quiet"
                  className="h-7 px-2"
                  onClick={() => edit([{ kind: 'delete', path: at }])}
                >
                  {t('properties.delete')}
                </Button>
              </div>
            </Row>
          );
        })}
      </dl>
      {!fields && (
        <AddProperty
          existing={Object.keys(data)}
          inside={path.length > 0}
          onAdd={(key, value) => edit([{ kind: 'set', path: [...path, key], value }])}
        />
      )}
    </div>
  );
}

function Row(props: {
  label: ReactNode;
  issue?: Issue | undefined;
  remove?: () => void;
  removeLabel?: string;
  children: ReactNode;
}) {
  const { label, issue, remove, removeLabel, children } = props;
  const { t } = useTranslation();
  return (
    <div className="contents">
      <dt className="truncate border-b border-rule/60 py-1.5 text-meta leading-7 text-ink-faint">
        {label}
      </dt>
      <dd className="flex min-w-0 items-start gap-2 border-b border-rule/60 py-1.5 text-ink">
        <div className="min-w-0 flex-1">
          {children}
          {issue && (
            <p className="mt-0.5 text-meta text-rubric">{t(`properties.issue.${issue.kind}`)}</p>
          )}
        </div>
        {remove && (
          <button
            type="button"
            aria-label={removeLabel}
            onClick={remove}
            className="mt-1 grid size-6 shrink-0 place-items-center rounded-sm text-ink-faint hover:bg-paper-sunken hover:text-ink"
          >
            <CloseIcon />
          </button>
        )}
      </dd>
    </div>
  );
}

/** A property's name; a double click (or Enter) renames it. */
function KeyName(props: { name: string; taken: string[]; onRename: (to: string) => boolean }) {
  const { name, taken, onRename } = props;
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);

  if (editing === null) {
    return (
      <button
        type="button"
        title={t('properties.renameHint')}
        onDoubleClick={() => {
          setEditing(name);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'F2') {
            e.preventDefault();
            setEditing(name);
          }
        }}
        className="max-w-full truncate rounded-sm text-left"
      >
        {name}
      </button>
    );
  }
  const commit = () => {
    const to = editing.trim();
    if (to && to !== name && !taken.includes(to)) onRename(to);
    setEditing(null);
  };
  return (
    <input
      aria-label={t('properties.renameLabel', { name })}
      value={editing}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- opened on purpose to rename
      autoFocus
      onChange={(e) => {
        setEditing(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setEditing(null);
      }}
      className="h-7 w-full rounded-sm border border-rule-strong bg-paper px-1.5 text-meta text-ink"
    />
  );
}

/** "+ Add property": a name and a kind. */
function AddProperty(props: {
  existing: string[];
  inside?: boolean;
  compact?: boolean;
  onAdd: (key: string, value: unknown) => boolean;
}) {
  const { existing, inside = false, compact = false, onAdd } = props;
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<FieldType>('text');

  if (!open) {
    return (
      <Button
        variant="quiet"
        className={compact ? 'h-7 px-2 text-meta' : 'mt-1 h-7 px-2 text-meta'}
        onClick={() => {
          setOpen(true);
        }}
      >
        <PlusIcon />
        {inside ? t('properties.addInside') : t('properties.addProperty')}
      </Button>
    );
  }
  const key = name.trim();
  const taken = existing.includes(key);
  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!key || taken) return;
        const value = type === 'date' ? new Date().toISOString().slice(0, 10) : FREE_START[type];
        if (onAdd(key, value ?? null)) {
          setOpen(false);
          setName('');
          setType('text');
        }
      }}
    >
      <label className="sr-only" htmlFor={`${id}-name`}>
        {t('properties.newName')}
      </label>
      <input
        id={`${id}-name`}
        value={name}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- opened on purpose to add a property
        autoFocus
        placeholder={t('properties.newName')}
        onChange={(e) => {
          setName(e.target.value);
        }}
        className="h-8 min-w-32 flex-1 rounded-sm border border-rule-strong bg-paper px-2 text-ui"
      />
      <label className="sr-only" htmlFor={`${id}-type`}>
        {t('properties.newType')}
      </label>
      <select
        id={`${id}-type`}
        value={type}
        onChange={(e) => {
          setType(e.target.value as FieldType);
        }}
        className="h-8 rounded-sm border border-rule-strong bg-paper px-1 text-ui"
      >
        {FREE_TYPES.map((ft) => (
          <option key={ft} value={ft}>
            {t(`properties.type.${ft}`)}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline" className="h-8 px-3" disabled={!key || taken}>
        {t('properties.add')}
      </Button>
      <Button
        variant="quiet"
        onClick={() => {
          setOpen(false);
        }}
      >
        {t('properties.cancel')}
      </Button>
      {taken && <p className="w-full text-meta text-rubric">{t('properties.taken')}</p>}
    </form>
  );
}

/** A value shown as it reads, for what can't be edited here. */
function ReadOnly({ value }: { value: PropertyValue }) {
  switch (value.kind) {
    case 'empty':
      return <>—</>;
    case 'text':
    case 'url':
    case 'date':
      return <>{value.value}</>;
    case 'number':
      return <>{value.value}</>;
    case 'boolean':
      return <>{String(value.value)}</>;
    case 'list':
      return (
        <>
          {value.items.map((item, i) => (
            <span key={i}>
              {i > 0 && ', '}
              <ReadOnly value={item} />
            </span>
          ))}
        </>
      );
    case 'object':
      return <>{`{ ${value.entries.map((e) => e.key).join(', ')} }`}</>;
  }
}
