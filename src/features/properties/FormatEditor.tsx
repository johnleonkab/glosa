import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DraftMovedError } from '../../core/github/drafts.ts';
import type { RepoRef, TreeFile } from '../../core/github/types.ts';
import { editFrontmatter } from '../../core/markdown/frontmatter.ts';
import {
  editsFor,
  FIELD_TYPES,
  formatTarget,
  fromDraft,
  governs,
  newField,
  parseSchema,
  schemaChanges,
  stringifySchema,
  toDraft,
  validate,
  valueAt,
  type DraftField,
  type FieldType,
  type PropertiesSchema,
  type SchemaChange,
} from '../../core/markdown/schema.ts';
import { dirname } from '../../core/paths.ts';
import { track } from '../../platform/web/analytics';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { CloseIcon, PlusIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { FixDialog } from './FixDialog';
import {
  useDocumentsWrite,
  useFormatDocuments,
  withFrontmatter,
  type FolderDocument,
} from './folder';
import { useOpenFile } from './useFolderSchema';

interface FormatEditorProps {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  text: string;
  toggle: ReactNode;
}

const isEmptyValue = (v: unknown) =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

const splitList = (text: string) =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** Updates the field at a path of indexes. */
function updateAt(
  fields: DraftField[],
  at: number[],
  change: (field: DraftField) => DraftField | null,
): DraftField[] {
  const [i, ...rest] = at;
  if (i === undefined) return fields;
  return fields.flatMap((f, j) => {
    if (j !== i) return [f];
    if (rest.length === 0) {
      const next = change(f);
      return next ? [next] : [];
    }
    return [{ ...f, fields: updateAt(f.fields, rest, change) }];
  });
}

/** Names that are empty or repeated at the same level. */
function namesProblem(fields: DraftField[]): boolean {
  const keys = fields.map((f) => f.key.trim());
  return (
    keys.some((k) => k === '') ||
    new Set(keys).size !== keys.length ||
    fields.some((f) => f.type === 'group' && namesProblem(f.fields))
  );
}

/**
 * The visual editor for a properties format (`properties.glosa.yaml`, or a named one such as
 * `intent.properties.glosa.yaml`): its properties, their kinds and options, and what changing
 * them does to the documents it governs. Saving writes the format and
 * every document it changes as one version.
 */
export function FormatEditor({ repo, branch, file, text, toggle }: FormatEditorProps) {
  const { t } = useTranslation();
  const folder = dirname(file.path);
  const folderName = folder || t('format.root');
  const target = formatTarget(file.path);
  /** What the format governs, in words: a folder, or every "intent.md" under it. */
  const scope =
    target === null
      ? folderName
      : t('format.namedScope', { name: `${target}.md`, folder: folderName });
  const read = parseSchema(text);
  const saved = read.status === 'ok' ? read.schema : null;

  const [source, setSource] = useState(text);
  const [fields, setFields] = useState<DraftField[]>(() => toDraft(saved?.fields ?? []));
  const [exclude, setExclude] = useState(() => (saved?.exclude ?? []).join(', '));
  const [showYaml, setShowYaml] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'neutral' | 'change'; text: string } | null>(null);
  // A new version of the format (saved here or elsewhere) resets the editor.
  if (text !== source) {
    setSource(text);
    setFields(toDraft(saved?.fields ?? []));
    setExclude((saved?.exclude ?? []).join(', '));
  }

  const { documents, loading } = useFormatDocuments(repo, branch, file.path);
  const write = useDocumentsWrite(repo, branch);
  const openFile = useOpenFile();

  if (!saved) {
    return (
      <Shell toggle={toggle} title={t('format.title', { folder: scope })}>
        <Notice tone="change">{t('format.invalid')}</Notice>
        <pre className="mt-4 overflow-x-auto font-mono text-meta leading-relaxed text-ink-muted">
          {text}
        </pre>
      </Shell>
    );
  }

  const next: PropertiesSchema = {
    fields: fromDraft(fields),
    exclude: splitList(exclude),
    extra: saved.extra,
  };
  const nextText = stringifySchema(next, file.path);
  const dirty = nextText !== stringifySchema(saved, file.path);
  const changes = schemaChanges(saved.fields, fields);
  const governed = documents.filter((d) => governs(next, file.path, d.path));
  const invalidNames = namesProblem(fields);

  const affected = (change: SchemaChange) =>
    governed.filter((d) => d.data && editsFor([change], d.data).length > 0);
  const withValue = (change: SchemaChange) =>
    governed.filter((d) => d.data && !isEmptyValue(valueAt(d.data, change.path)));
  const removals = changes.filter((c) => c.kind === 'remove');
  const valuesLost = removals.reduce((n, c) => n + withValue(c).length, 0);

  const nonConforming = documents.filter(
    (d) =>
      governs(saved, file.path, d.path) && (d.data === null || validate(saved, d.data).length > 0),
  );

  const save = async () => {
    setConfirming(false);
    setSaving(true);
    setMessage(null);
    const skipped: string[] = [];
    try {
      const { changed } = await write({
        format: file.path,
        extra: [{ path: file.path, mode: file.mode, content: nextText }],
        message: t('commits.format', { folder: scope }),
        change: (doc: FolderDocument) => {
          if (!governs(next, file.path, doc.path)) return null;
          if (doc.data === null) {
            skipped.push(doc.path);
            return null;
          }
          const edits = editsFor(changes, doc.data);
          if (edits.length === 0) return null;
          try {
            return withFrontmatter(doc, editFrontmatter(doc.frontmatter, edits));
          } catch {
            skipped.push(doc.path);
            return null;
          }
        },
      });
      track('properties_format_saved', { documents: changed, changes: changes.length });
      setMessage({
        tone: skipped.length > 0 ? 'change' : 'neutral',
        text:
          t('format.saved', { count: changed }) +
          (skipped.length > 0 ? ` ${t('format.skipped', { paths: skipped.join(', ') })}` : ''),
      });
    } catch (error) {
      setMessage({
        tone: 'change',
        text: error instanceof DraftMovedError ? t('format.moved') : t('format.error'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell
      toggle={toggle}
      title={t('format.title', { folder: scope })}
      action={
        <Button
          variant="primary"
          disabled={!dirty || invalidNames || saving}
          onClick={() => {
            if (valuesLost > 0) setConfirming(true);
            else void save();
          }}
        >
          {saving ? t('format.saving') : t('editor.saveVersion')}
        </Button>
      }
    >
      <p className="text-ink-muted">
        {target === null
          ? t('format.intro', { folder: folderName })
          : t('format.introNamed', { name: `${target}.md`, folder: folderName })}
      </p>

      <div className="mt-6 flex items-baseline justify-between border-b border-rule pb-1.5">
        <h2 className="text-meta font-semibold text-ink-muted">{t('format.properties')}</h2>
        <button
          type="button"
          aria-pressed={showYaml}
          onClick={() => {
            setShowYaml((v) => !v);
          }}
          className="rounded-sm px-1 text-meta text-ink-faint hover:text-ink"
        >
          {showYaml ? t('properties.showProperties') : t('properties.showSource')}
        </button>
      </div>

      {showYaml ? (
        <pre className="mt-3 overflow-x-auto font-mono text-meta leading-relaxed text-ink-muted">
          {nextText}
        </pre>
      ) : (
        <>
          <FieldList
            fields={fields}
            at={[]}
            onChange={(at, change) => {
              setFields((all) => updateAt(all, at, change));
            }}
          />
          <Button
            variant="quiet"
            className="mt-2 h-7 px-2 text-meta"
            onClick={() => {
              setFields((all) => [...all, { ...newField(''), origin: null, fields: [] }]);
            }}
          >
            <PlusIcon />
            {t('properties.addProperty')}
          </Button>
          {invalidNames && <p className="mt-2 text-meta text-rubric">{t('format.badNames')}</p>}
        </>
      )}

      <ExcludeInput value={exclude} onChange={setExclude} named={target !== null} />

      {dirty && (
        <section className="mt-6" aria-labelledby="format-effects">
          <h2 id="format-effects" className="text-meta font-semibold text-ink-muted">
            {t('format.effects')}
          </h2>
          {loading ? (
            <Loading />
          ) : (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
              {changes.map((c, i) => (
                <li key={i}>
                  {c.kind === 'add'
                    ? t('format.effect.add', {
                        name: c.path.join(' › '),
                        count: affected(c).length,
                      })
                    : c.kind === 'rename'
                      ? t('format.effect.rename', {
                          from: c.path.join(' › '),
                          to: c.to,
                          count: affected(c).length,
                        })
                      : t('format.effect.remove', {
                          name: c.path.join(' › '),
                          count: affected(c).length,
                          values: withValue(c).length,
                        })}
                </li>
              ))}
              <li className="text-ink-muted">{t('format.effect.values')}</li>
            </ul>
          )}
        </section>
      )}

      {message && (
        <div className="mt-6">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      <section className="mt-8" aria-labelledby="format-documents">
        <h2
          id="format-documents"
          className="border-b border-rule pb-1.5 text-meta font-semibold text-ink-muted"
        >
          {t('format.documents')}
        </h2>
        {loading ? (
          <Loading />
        ) : nonConforming.length === 0 ? (
          <p className="mt-2 text-ink-muted">
            {t('format.allFollow', {
              count: documents.filter((d) => governs(saved, file.path, d.path)).length,
            })}
          </p>
        ) : (
          <>
            <div className="mt-2">
              <Notice
                tone="change"
                action={
                  <Button
                    variant="outline"
                    className="h-8 px-3"
                    disabled={dirty}
                    title={dirty ? t('format.saveFirst') : undefined}
                    onClick={() => {
                      setFixing(true);
                    }}
                  >
                    {t('format.fix')}
                  </Button>
                }
              >
                {t('format.someDont', { count: nonConforming.length })}
              </Notice>
            </div>
            <ul className="mt-2 space-y-0.5">
              {nonConforming.map((d) => (
                <li key={d.path}>
                  <button
                    type="button"
                    onClick={() => {
                      openFile(d.path);
                    }}
                    className="rounded-sm text-left text-lapis hover:underline"
                  >
                    {d.path}
                  </button>
                  <span className="text-meta text-ink-faint">
                    {' · '}
                    {d.data === null
                      ? t('format.unreadable')
                      : validate(saved, d.data)
                          .map((i) => `${i.path.join(' › ')} (${t(`properties.issue.${i.kind}`)})`)
                          .join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <FormDialog
        open={confirming}
        title={t('format.confirmRemove', {
          names: removals.map((c) => c.path.join(' › ')).join(', '),
          count: valuesLost,
        })}
        fields={[]}
        initialValues={{}}
        confirmLabel={t('format.confirmRemoveAction')}
        cancelLabel={t('properties.cancel')}
        onConfirm={() => void save()}
        onCancel={() => {
          setConfirming(false);
        }}
      />
      {fixing && (
        <FixDialog
          repo={repo}
          branch={branch}
          format={file.path}
          scope={scope}
          schema={saved}
          documents={nonConforming}
          onClose={(result) => {
            setFixing(false);
            if (result !== null)
              setMessage({ tone: 'neutral', text: t('format.fixed', { count: result }) });
          }}
        />
      )}
    </Shell>
  );
}

function Shell(props: {
  title: string;
  toggle: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-rule px-4">
        <p className="min-w-0 flex-1 truncate text-meta text-ink">{props.title}</p>
        {props.action}
        {props.toggle}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-paper-raised">
        <div className="mx-auto max-w-[80ch] px-6 py-8 text-ui">{props.children}</div>
      </div>
    </div>
  );
}

function FieldList(props: {
  fields: DraftField[];
  at: number[];
  onChange: (at: number[], change: (f: DraftField) => DraftField | null) => void;
}) {
  const { fields, at, onChange } = props;
  return (
    <ul className={at.length > 0 ? 'ml-4 border-l border-rule pl-3' : ''}>
      {fields.map((field, i) => (
        <li key={i} className="border-b border-rule/60 py-2">
          <FieldEditor field={field} at={[...at, i]} onChange={onChange} />
        </li>
      ))}
    </ul>
  );
}

function FieldEditor(props: {
  field: DraftField;
  at: number[];
  onChange: (at: number[], change: (f: DraftField) => DraftField | null) => void;
}) {
  const { field, at, onChange } = props;
  const { t } = useTranslation();
  const id = useId();
  const set = (patch: Partial<DraftField>) => {
    onChange(at, (f) => ({ ...f, ...patch }));
  };
  const name = field.key || t('format.unnamed');
  const renamed = field.origin !== null && field.origin.at(-1) !== field.key;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`${id}-key`}>
          {t('format.name')}
        </label>
        <input
          id={`${id}-key`}
          value={field.key}
          placeholder={t('format.name')}
          onChange={(e) => {
            set({ key: e.target.value.replace(/\s+/g, '_') });
          }}
          className="h-8 w-44 rounded-sm border border-rule-strong bg-paper px-2 font-mono text-meta"
        />
        <label className="sr-only" htmlFor={`${id}-type`}>
          {t('format.type', { name })}
        </label>
        <select
          id={`${id}-type`}
          value={field.type}
          onChange={(e) => {
            const type = e.target.value as FieldType;
            const { default: _drop, ...rest } = field;
            onChange(at, () => ({
              ...rest,
              type,
              required: type === 'group' ? true : field.required,
              options: type === 'text' || type === 'list' ? field.options : [],
              fields: type === 'group' ? field.fields : [],
            }));
          }}
          className="h-8 rounded-sm border border-rule-strong bg-paper px-1 text-ui"
        >
          {FIELD_TYPES.map((ft) => (
            <option key={ft} value={ft}>
              {t(`properties.type.${ft}`)}
            </option>
          ))}
        </select>
        {field.type !== 'group' && (
          <label className="flex items-center gap-1.5 text-meta text-ink-muted">
            <input
              type="checkbox"
              checked={field.required}
              onChange={(e) => {
                set({ required: e.target.checked });
              }}
              className="accent-ink"
            />
            {t('format.required')}
          </label>
        )}
        <div className="flex-1" />
        <button
          type="button"
          aria-label={t('format.remove', { name })}
          onClick={() => {
            onChange(at, () => null);
          }}
          className="grid size-7 place-items-center rounded-sm text-ink-faint hover:bg-paper-sunken hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>

      {renamed && (
        <p className="mt-1 text-meta text-ink-faint">
          {t('format.renamedFrom', { name: field.origin?.at(-1) ?? '' })}
        </p>
      )}

      {(field.type === 'text' || field.type === 'list') && (
        <OptionsInput
          label={t('format.options', { name })}
          value={field.options}
          onChange={(options) => {
            set({ options });
          }}
        />
      )}

      <DefaultInput
        key={`${field.type}:${String(field.default)}`}
        field={field}
        name={name}
        onChange={(value) => {
          onChange(at, (f) => {
            const { default: _drop, ...rest } = f;
            return value === undefined ? rest : { ...rest, default: value };
          });
        }}
      />

      {field.type === 'group' && (
        <div className="mt-2">
          <FieldList fields={field.fields} at={at} onChange={onChange} />
          <Button
            variant="quiet"
            className="ml-4 mt-1 h-7 px-2 text-meta"
            onClick={() => {
              set({ fields: [...field.fields, { ...newField(''), origin: null, fields: [] }] });
            }}
          >
            <PlusIcon />
            {t('properties.addInside')}
          </Button>
        </div>
      )}
    </div>
  );
}

function OptionsInput(props: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const { label, value, onChange } = props;
  const { t } = useTranslation();
  const id = useId();
  const joined = value.join(', ');
  const [draft, setDraft] = useState(joined);
  const [source, setSource] = useState(joined);
  if (joined !== source) {
    setSource(joined);
    setDraft(joined);
  }
  return (
    <div className="mt-2 flex items-center gap-2">
      <label htmlFor={id} className="w-28 shrink-0 text-meta text-ink-faint">
        {t('format.optionsShort')}
      </label>
      <input
        id={id}
        aria-label={label}
        value={draft}
        placeholder={t('format.optionsHint')}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={() => {
          onChange(splitList(draft));
        }}
        className="h-7 flex-1 rounded-sm border border-rule bg-paper px-2 text-meta"
      />
    </div>
  );
}

function DefaultInput(props: {
  field: DraftField;
  name: string;
  onChange: (value: unknown) => void;
}) {
  const { field, name, onChange } = props;
  const { t } = useTranslation();
  const id = useId();
  const value = field.default;
  const label = (
    <label htmlFor={id} className="w-28 shrink-0 text-meta text-ink-faint">
      {t('format.default')}
    </label>
  );
  const box = 'h-7 flex-1 rounded-sm border border-rule bg-paper px-2 text-meta';

  let control: ReactNode = null;
  if (field.type === 'boolean') {
    control = (
      <select
        id={id}
        aria-label={t('format.defaultOf', { name })}
        value={value === true ? 'yes' : value === false ? 'no' : ''}
        onChange={(e) => {
          onChange(e.target.value === '' ? undefined : e.target.value === 'yes');
        }}
        className={box}
      >
        <option value="">—</option>
        <option value="yes">{t('properties.yes')}</option>
        <option value="no">{t('properties.no')}</option>
      </select>
    );
  } else if (field.type === 'text' && field.options.length > 0) {
    control = (
      <select
        id={id}
        aria-label={t('format.defaultOf', { name })}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => {
          onChange(e.target.value === '' ? undefined : e.target.value);
        }}
        className={box}
      >
        <option value="">—</option>
        {field.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  } else if (field.type === 'date') {
    control = (
      <input
        id={id}
        type="date"
        aria-label={t('format.defaultOf', { name })}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => {
          onChange(e.target.value === '' ? undefined : e.target.value);
        }}
        className={box}
      />
    );
  } else if (
    field.type === 'text' ||
    field.type === 'number' ||
    field.type === 'url' ||
    field.type === 'email'
  ) {
    control = (
      <input
        id={id}
        aria-label={t('format.defaultOf', { name })}
        defaultValue={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
        onBlur={(e) => {
          const raw = e.target.value.trim();
          if (raw === '') {
            onChange(undefined);
            return;
          }
          if (field.type === 'number') {
            const n = Number(raw.replace(',', '.'));
            onChange(Number.isFinite(n) ? n : undefined);
            return;
          }
          onChange(raw);
        }}
        className={box}
      />
    );
  }
  if (!control) return null;
  return (
    <div className="mt-2 flex items-center gap-2">
      {label}
      {control}
    </div>
  );
}

function ExcludeInput(props: { value: string; onChange: (v: string) => void; named: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="mt-8">
      <label htmlFor={id} className="block text-meta font-semibold text-ink-muted">
        {t('format.exclude')}
      </label>
      <input
        id={id}
        value={props.value}
        placeholder={props.named ? 'login/intent.md' : 'index.md, notas.md'}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
        aria-describedby={`${id}-hint`}
        className="mt-1 h-8 w-full rounded-sm border border-rule-strong bg-paper px-2 text-ui"
      />
      <p id={`${id}-hint`} className="mt-1 text-meta text-ink-faint">
        {props.named ? t('format.excludeHintNamed') : t('format.excludeHint')}
      </p>
    </div>
  );
}
