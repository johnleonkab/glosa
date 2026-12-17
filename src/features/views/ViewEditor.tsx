import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DraftMovedError } from '../../core/github/drafts.ts';
import type { RepoRef, TreeFile } from '../../core/github/types.ts';
import { editFrontmatter, type FrontmatterEdit } from '../../core/markdown/frontmatter.ts';
import { formatTarget } from '../../core/markdown/schema.ts';
import { checkName } from '../../core/paths.ts';
import { isClean, withValue, type PendingView } from '../../core/views/pending.ts';
import {
  applyView,
  FILE_PROPERTIES,
  newView,
  parseView,
  propertyPath,
  stringifyView,
  textOf,
  valueOf,
  viewFileTitle,
  type Layout,
  type ViewDef,
  type ViewFile,
} from '../../core/views/view.ts';
import { track } from '../../platform/web/analytics';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { BoardIcon, MoreIcon, PlusIcon, SaveIcon, TableIcon, UndoIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { MenuButton } from '../../ui/MenuButton';
import { Notice } from '../../ui/Notice';
import { ariaShortcut, matchesShortcut, SHORTCUTS, shortcutLabel } from '../../ui/shortcuts';
import { SaveVersionDialog } from '../editor/SaveVersionDialog';
import { useDocumentsWrite, withFrontmatter } from '../properties/folder';
import { useOpenFile } from '../properties/useFolderSchema';
import { useWorkspace } from '../workspace/workspace-context';
import { ViewBoard } from './ViewBoard';
import { ViewTable } from './ViewTable';
import { defaultShown, groupable } from './labels';
import { ViewToolbar } from './ViewToolbar';
import { useViewData, usePendingView, type ViewRow } from './useViewData';

interface ViewEditorProps {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  text: string;
  toggle: ReactNode;
}

/** Sets a value at a dotted property inside a copy of the data. */
function withProperty(
  data: Record<string, unknown>,
  property: string,
  value: unknown,
): Record<string, unknown> {
  const path = propertyPath(data, property);
  const copy = { ...data };
  let node: Record<string, unknown> = copy;
  path.forEach((key, i) => {
    if (i === path.length - 1) {
      node[key] = value;
      return;
    }
    const next = node[key];
    const child =
      typeof next === 'object' && next !== null && !Array.isArray(next)
        ? { ...(next as Record<string, unknown>) }
        : {};
    node[key] = child;
    node = child;
  });
  return copy;
}

/**
 * A view file (`<name>.view.glosa.yaml`) opened as what it describes: its documents as a table
 * or a board. Values edited here, and the view's own settings, stay on this device until "Save
 * version" writes them all as one version on top of the draft's latest one.
 */
export function ViewEditor({ repo, branch, file, text, toggle }: ViewEditorProps) {
  const { t } = useTranslation();
  const saved = parseView(text);
  const { pending, ready, update, clear } = usePendingView(repo, branch, file.path, file.sha);

  if (saved.status === 'invalid') {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-11 shrink-0 items-center justify-end gap-3 border-b border-rule px-4">
          {toggle}
        </div>
        <div className="max-w-2xl p-8">
          <Notice tone="change">{t('views.invalid')}</Notice>
          <pre className="mt-4 overflow-x-auto font-mono text-meta leading-relaxed text-ink-muted">
            {text}
          </pre>
        </div>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="p-8">
        <Loading />
      </div>
    );
  }
  const pendingFile = pending?.file ? parseView(pending.file) : null;
  const config = pendingFile?.status === 'ok' ? pendingFile.file : saved.file;
  return (
    <ViewBody
      repo={repo}
      branch={branch}
      file={file}
      saved={saved.file}
      config={config}
      pending={pending}
      update={update}
      clear={clear}
      toggle={toggle}
    />
  );
}

function ViewBody(props: {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  saved: ViewFile;
  config: ViewFile;
  pending: PendingView | null;
  update: ReturnType<typeof usePendingView>['update'];
  clear: () => Promise<void>;
  toggle: ReactNode;
}) {
  const { repo, branch, file, saved, config, pending, update, clear, toggle } = props;
  const { t } = useTranslation();
  const openFile = useOpenFile();
  const workspace = useWorkspace();
  const write = useDocumentsWrite(repo, branch);
  const data = useViewData(repo, branch, file.path, config);
  const [active, setActive] = useState(0);
  const [draggingView, setDraggingView] = useState<number | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'neutral' | 'change'; text: string } | null>(null);
  const [naming, setNaming] = useState<
    { kind: 'add'; layout: Layout } | { kind: 'rename' } | { kind: 'create'; key: string } | null
  >(null);

  const index = Math.min(active, config.views.length - 1);
  const view = config.views[index] ?? newView('');
  const title = viewFileTitle(file.path);
  const viewName = (v: ViewDef, i: number) => v.name || t('views.untitled', { n: i + 1 });

  const setConfig = (next: ViewFile) => {
    const nextText = stringifyView(next);
    update((p) => ({
      ...p,
      file: nextText === stringifyView(saved) ? null : nextText,
      updatedAt: Date.now(),
    }));
  };
  /** Puts the view at `from` in the place of the one at `to`, keeping it selected. */
  const moveView = (from: number, to: number) => {
    if (to < 0 || to >= config.views.length || from === to) return;
    const views = [...config.views];
    const [moving] = views.splice(from, 1);
    if (!moving) return;
    views.splice(to, 0, moving);
    setConfig({ ...config, views });
    setActive(to);
  };
  const setView = (next: ViewDef) => {
    setConfig({ ...config, views: config.views.map((v, i) => (i === index ? next : v)) });
  };

  // Values as they will be once saved: the documents' own, with this view's changes on top.
  const rows: ViewRow[] = data.rows.map((row) => {
    const changes = pending?.values[row.path];
    if (!changes || !row.data) return row;
    let next = row.data;
    for (const [property, value] of Object.entries(changes)) {
      next = withProperty(next, property, value);
    }
    return { ...row, data: next };
  });
  const shownRows = applyView(rows, view);
  const allProperties = [...FILE_PROPERTIES, ...data.properties];
  const columns = view.properties ?? defaultShown(view, allProperties);
  const changed = (path: string, property: string) =>
    pending?.values[path] !== undefined && property in (pending.values[path] ?? {});
  /** Every value the documents have for a property (list items one by one), sorted. */
  const suggestions = (property: string): string[] => {
    const found = new Set<string>();
    for (const row of rows) {
      const value = valueOf(row, property);
      for (const item of Array.isArray(value) ? value : [value]) {
        const text = textOf(item);
        if (text !== '') found.add(text);
      }
    }
    return [...found].sort((x, y) => x.localeCompare(y)).slice(0, 200);
  };
  const changedDocs = Object.keys(pending?.values ?? {}).length;
  const dirty = !isClean(pending);

  const groupLabel = (property: string, key: string) => {
    if (key === '') return t('views.noValue');
    if (data.kindOf(property)?.type === 'boolean') {
      return key === 'true' ? t('properties.yes') : t('properties.no');
    }
    return key;
  };

  const edit = (row: ViewRow, property: string, value: unknown) => {
    const original = data.rows.find((r) => r.path === row.path);
    const before = original ? valueOf(original, property) : undefined;
    update((p) => withValue(p, row.path, property, value, before));
  };

  /** The value a board column stands for, in the property's kind. */
  const columnValue = (property: string, key: string): unknown => {
    if (key === '') return null;
    const kind = data.kindOf(property);
    if (kind?.type === 'boolean') return key === 'true';
    if (kind?.type === 'number' && Number.isFinite(Number(key))) return Number(key);
    return key;
  };

  const save = async (message: string) => {
    if (!pending) return;
    setSaving(true);
    setSaveError(null);
    const skipped: string[] = [];
    const values = pending.values;
    try {
      const { changed: count } = await write({
        paths: Object.keys(values),
        message,
        extra: pending.file ? [{ path: file.path, mode: file.mode, content: pending.file }] : [],
        change: (doc) => {
          const changes = values[doc.path];
          if (!changes) return null;
          if (doc.data === null) {
            skipped.push(doc.path);
            return null;
          }
          const edits: FrontmatterEdit[] = Object.entries(changes).map(([property, value]) => ({
            kind: 'set',
            path: propertyPath(doc.data, property),
            value: value ?? null,
          }));
          try {
            return withFrontmatter(doc, editFrontmatter(doc.frontmatter, edits));
          } catch {
            skipped.push(doc.path);
            return null;
          }
        },
      });
      track('view_saved', { documents: count, settings: pending.file !== null });
      await clear();
      setSaveOpen(false);
      setNotice(
        skipped.length > 0
          ? { tone: 'change', text: t('views.skipped', { paths: skipped.join(', ') }) }
          : null,
      );
    } catch (error) {
      setSaveError(error instanceof DraftMovedError ? t('views.moved') : t('views.saveError'));
    } finally {
      setSaving(false);
    }
  };

  // ⌘S saves, as in documents, when this tab is the visible one.
  const rootRef = useRef<HTMLDivElement>(null);
  const openSaveRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    openSaveRef.current = dirty
      ? () => {
          setSaveError(null);
          setSaveOpen(true);
        }
      : null;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!matchesShortcut(e, SHORTCUTS.saveVersion)) return;
      const el = rootRef.current;
      if (!el || el.closest('[hidden]') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      openSaveRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Documents are created where the view looks, unless its format covers documents by name
  // anywhere below (then where to put a new one isn't clear).
  const canCreate = data.format.status !== 'ok' || formatTarget(data.format.path) === null;
  const createIn = async (name: string, key: string | null) => {
    try {
      const path = await workspace.createDocument(data.folder, name);
      track('view_document_created', { layout: view.layout });
      if (key !== null && view.group) {
        const property = view.group;
        const value = columnValue(property, key);
        update((p) => withValue(p, path, property, value, undefined));
      }
    } catch {
      setNotice({ tone: 'change', text: t('create.error') });
    }
  };

  const boardGroup =
    view.layout === 'board'
      ? (view.group ?? groupable(allProperties, data.kindOf)[0] ?? null)
      : null;
  const boardKind = boardGroup ? data.kindOf(boardGroup) : null;

  const dirtyLabel =
    changedDocs > 0 ? t('views.unsavedDocs', { count: changedDocs }) : t('views.unsavedSettings');

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-rule px-4">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-meta" aria-live="polite">
          <span
            aria-hidden="true"
            className={`size-1.5 shrink-0 rounded-full ${dirty ? 'bg-rubric' : 'bg-rule-strong'}`}
          />
          <span className={`truncate ${dirty ? 'text-ink' : 'text-ink-faint'}`}>
            {dirty ? dirtyLabel : t('editor.upToDate')}
          </span>
        </p>
        {dirty && (
          <Button
            variant="quiet"
            title={t('views.discard')}
            onClick={() => {
              track('view_discarded');
              void clear();
            }}
          >
            <UndoIcon />
            <span className="hidden lg:inline">{t('editor.discard')}</span>
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!dirty}
          aria-keyshortcuts={ariaShortcut(SHORTCUTS.saveVersion)}
          title={`${t('editor.saveVersion')} (${shortcutLabel(SHORTCUTS.saveVersion)})`}
          onClick={() => {
            setSaveError(null);
            setSaveOpen(true);
          }}
        >
          <SaveIcon />
          {t('editor.saveVersion')}
        </Button>
        {toggle}
      </div>

      <div className="shrink-0 px-6 pt-6">
        <h1 className="font-serif text-title text-ink">{title}</h1>
        <p className="mt-1 text-meta text-ink-muted">
          {data.format.status === 'ok' || data.format.status === 'invalid'
            ? t('views.sourceFormat', {
                folder: data.folder || t('format.root'),
                format: data.format.path,
              })
            : t('views.source', { folder: data.folder || t('format.root') })}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-rule px-6 pt-4">
        {/* The tabs scroll sideways when there are many; "+" stays outside, so its menu isn't clipped. */}
        <div className="flex min-w-0 flex-1 items-end">
          <div
            role="tablist"
            aria-label={t('views.views')}
            className="-mb-px flex min-w-0 items-end overflow-x-auto"
          >
            {config.views.map((v, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === index}
                tabIndex={i === index ? 0 : -1}
                aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', viewName(v, i));
                  setDraggingView(i);
                }}
                onDragEnd={() => {
                  setDraggingView(null);
                }}
                onDragOver={(e) => {
                  if (draggingView === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingView !== null) moveView(draggingView, i);
                  setDraggingView(null);
                }}
                onClick={() => {
                  setActive(i);
                }}
                onKeyDown={(e) => {
                  if (e.altKey && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                    e.preventDefault();
                    moveView(i, i + (e.key === 'ArrowRight' ? 1 : -1));
                    return;
                  }
                  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const next = (i + step + config.views.length) % config.views.length;
                  setActive(next);
                  (
                    e.currentTarget.parentElement?.children[next] as HTMLElement | undefined
                  )?.focus();
                }}
                onDoubleClick={() => {
                  setNaming({ kind: 'rename' });
                }}
                className={`flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-ui text-ink-muted hover:text-ink aria-selected:border-ink aria-selected:text-ink [&:not([aria-selected=true])]:border-transparent ${draggingView === i ? 'opacity-50' : ''}`}
              >
                {v.layout === 'board' ? <BoardIcon /> : <TableIcon />}
                {viewName(v, i)}
              </button>
            ))}
          </div>
          <MenuButton
            align="start"
            label={t('views.addView')}
            items={[
              {
                id: 'table',
                label: t('views.newTable'),
                icon: <TableIcon />,
                onSelect: () => {
                  setNaming({ kind: 'add', layout: 'table' });
                },
              },
              {
                id: 'board',
                label: t('views.newBoard'),
                icon: <BoardIcon />,
                onSelect: () => {
                  setNaming({ kind: 'add', layout: 'board' });
                },
              },
            ]}
            className="mb-1 ml-1 grid size-7 shrink-0 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink aria-expanded:bg-paper-sunken aria-expanded:text-ink"
          >
            <PlusIcon />
          </MenuButton>
        </div>
        <div className="mb-1 flex items-center gap-0.5">
          <ViewToolbar
            view={view}
            properties={allProperties}
            kindOf={data.kindOf}
            suggestions={suggestions}
            onChange={setView}
          />
          <MenuButton
            label={t('views.viewMenu', { name: viewName(view, index) })}
            items={[
              {
                id: 'rename',
                label: t('views.rename'),
                onSelect: () => {
                  setNaming({ kind: 'rename' });
                },
              },
              view.layout === 'table'
                ? {
                    id: 'layout',
                    label: t('views.asBoard'),
                    icon: <BoardIcon />,
                    onSelect: () => {
                      setView({
                        ...view,
                        layout: 'board',
                        properties: null,
                        group: groupable(allProperties, data.kindOf).includes(view.group ?? '')
                          ? view.group
                          : null,
                      });
                    },
                  }
                : {
                    id: 'layout',
                    label: t('views.asTable'),
                    icon: <TableIcon />,
                    onSelect: () => {
                      setView({ ...view, layout: 'table', properties: null });
                    },
                  },
              ...(config.views.length > 1
                ? [
                    {
                      id: 'delete',
                      label: t('views.deleteView'),
                      onSelect: () => {
                        setConfig({ ...config, views: config.views.filter((_, i) => i !== index) });
                        setActive(Math.max(0, index - 1));
                      },
                    },
                  ]
                : []),
            ]}
            className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink aria-expanded:bg-paper-sunken aria-expanded:text-ink"
          >
            <MoreIcon />
          </MenuButton>
        </div>
      </div>

      {(notice !== null || data.truncated || data.limited || data.format.status === 'invalid') && (
        <div className="shrink-0 space-y-2 px-6 pt-3">
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          {data.truncated && <Notice>{t('tree.truncated')}</Notice>}
          {data.limited && <Notice>{t('views.limited', { count: data.total })}</Notice>}
          {data.format.status === 'invalid' && (
            <Notice tone="change">{t('views.formatInvalid', { path: data.format.path })}</Notice>
          )}
        </div>
      )}

      <div
        role="tabpanel"
        aria-label={viewName(view, index)}
        // No padding on the scrolling box itself: a sticky table header would stop below it and
        // let rows show through the gap. The spacing lives on the box inside.
        className="min-h-0 flex-1 overflow-auto"
      >
        <div className="px-6 py-4">
          {data.loading && data.rows.length === 0 ? (
            <Loading />
          ) : data.rows.length === 0 ? (
            <p className="text-ink-muted">
              {t('views.empty', { folder: data.folder || t('format.root') })}
            </p>
          ) : view.layout === 'board' ? (
            boardGroup && boardKind ? (
              <ViewBoard
                view={{ ...view, group: boardGroup }}
                rows={shownRows}
                shown={
                  view.properties ?? defaultShown({ ...view, group: boardGroup }, allProperties)
                }
                kind={boardKind}
                changed={changed}
                groupLabel={groupLabel}
                onMove={(row, key) => {
                  edit(row, boardGroup, columnValue(boardGroup, key));
                }}
                onOpen={openFile}
                onReorder={(order) => {
                  setView({ ...view, group: boardGroup, order });
                }}
                onCreate={
                  canCreate
                    ? (key) => {
                        setNaming({ kind: 'create', key });
                      }
                    : null
                }
              />
            ) : (
              <Notice>{t('views.boardNeedsProperty')}</Notice>
            )
          ) : (
            <>
              <ViewTable
                view={view}
                rows={shownRows}
                columns={columns}
                kindOf={data.kindOf}
                changed={changed}
                groupLabel={groupLabel}
                onEdit={edit}
                onOpen={openFile}
                onSort={(property) => {
                  const current = view.sort[0];
                  const rest = view.sort.filter((s) => s.property !== property);
                  const sort =
                    current?.property !== property
                      ? [{ property, direction: 'asc' as const }, ...rest]
                      : current.direction === 'asc'
                        ? [{ property, direction: 'desc' as const }, ...rest]
                        : rest;
                  setView({ ...view, sort });
                }}
              />
              {canCreate && (
                <Button
                  variant="quiet"
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    setNaming({ kind: 'create', key: '' });
                  }}
                >
                  <PlusIcon />
                  {t('create.newDocument')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <p
        className="shrink-0 border-t border-rule px-6 py-2 text-meta text-ink-faint"
        aria-live="polite"
      >
        {data.loading
          ? t('views.loading', { loaded: data.loaded, total: data.total })
          : shownRows.length === rows.length
            ? t('views.count', { count: rows.length })
            : t('views.countFiltered', { count: shownRows.length, total: rows.length })}
      </p>

      <SaveVersionDialog
        open={saveOpen}
        fileName={title}
        saving={saving}
        error={saveError}
        onCancel={() => {
          setSaveOpen(false);
        }}
        onConfirm={(message) => {
          void save(message);
        }}
      />
      <FormDialog
        open={naming !== null}
        title={
          naming?.kind === 'create'
            ? t('create.newDocument')
            : naming?.kind === 'rename'
              ? t('views.rename')
              : naming?.layout === 'board'
                ? t('views.newBoard')
                : t('views.newTable')
        }
        fields={[
          {
            name: 'name',
            label: naming?.kind === 'create' ? t('tree.newDocumentName') : t('views.name'),
            required: true,
          },
        ]}
        initialValues={{
          name: naming?.kind === 'rename' ? view.name : '',
        }}
        confirmLabel={naming?.kind === 'rename' ? t('views.renameConfirm') : t('views.create')}
        cancelLabel={t('properties.cancel')}
        onCancel={() => {
          setNaming(null);
        }}
        onConfirm={(values) => {
          const name = (values.name ?? '').trim();
          const current = naming;
          setNaming(null);
          if (!current || name === '') return;
          if (current.kind === 'create') {
            if (checkName(name) !== null) {
              setNotice({ tone: 'change', text: t('create.error') });
              return;
            }
            void createIn(name, view.layout === 'board' ? current.key : null);
          } else if (current.kind === 'rename') {
            setView({ ...view, name });
          } else {
            const group =
              current.layout === 'board'
                ? (groupable(allProperties, data.kindOf)[0] ?? null)
                : null;
            setConfig({
              ...config,
              views: [...config.views, newView(name, current.layout, group)],
            });
            setActive(config.views.length);
            track('view_added', { layout: current.layout });
          }
        }}
      />
    </div>
  );
}
