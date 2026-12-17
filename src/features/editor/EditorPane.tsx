import { useMutation, useQueryClient } from '@tanstack/react-query';
import { track } from '../../platform/web/analytics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useFileContent } from '../../app/queries';
import { saveVersion } from '../../core/github/api.ts';
import type { FileContent, RepoRef, TreeFile } from '../../core/github/types.ts';
import { locateAnchor, type TextAnchor } from '../../core/comments/anchor.ts';
import { fileKind } from '../../core/files.ts';
import {
  SIDE_DEFAULT,
  SIDE_MAX,
  SIDE_MIN,
  useTabPanel,
  useTabsStore,
  workspaceKeyOf,
  type SidePanel,
} from '../../state/tabs';
import { Button } from '../../ui/Button';
import { SaveIcon, UndoIcon } from '../../ui/icons';
import { ariaShortcut, matchesShortcut, SHORTCUTS, shortcutLabel } from '../../ui/shortcuts';
import { ColumnResizer } from '../../ui/ColumnResizer';
import { HistoryPanel } from '../history/HistoryPanel';
import { HistoryToggle } from '../history/HistoryToggle';
import { CommentsPanel } from '../comments/CommentsPanel';
import { CommentsToggle } from '../comments/CommentsToggle';
import { pendingId, threadId, useCommentsUi } from '../comments/comments-ui';
import { useCommentActions, usePendingComments, useThreads } from '../comments/useComments';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { FileViewer } from './FileViewer';
import { isFormatFile } from '../../core/markdown/schema.ts';
import { FormatEditor } from '../properties/FormatEditor';
import { isViewFile } from '../../core/views/view.ts';
import { ViewEditor } from '../views/ViewEditor';
import { useFolderSchema, useOpenFile } from '../properties/useFolderSchema';
import { markdownToText, normalizeMarkdown } from './markdown';
import { mergeDocument, resolveDocument } from '../../core/markdown/merge.ts';
import { ResolveDialog } from './ResolveDialog';
import { SaveVersionDialog } from './SaveVersionDialog';
import { useIncomingVersions } from './useIncomingVersions';
import { useDraft } from './useDraft';
import { WysiwygEditor, type EditorComments } from './WysiwygEditor';

interface EditorPaneProps {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  editable: boolean;
}

/**
 * A document with its toolbar, plus one side column (history or comments) when open.
 * Which column is open, and how wide, is remembered per tab.
 */
export function EditorPane({ repo, branch, file, editable }: EditorPaneProps) {
  const { t } = useTranslation();
  const workspace = workspaceKeyOf(repo, branch);
  const panel = useTabPanel(workspace, file.path);
  const setPanel = useTabsStore((s) => s.setPanel);
  const sideId = `side-${encodeURIComponent(file.path).replace(/%/g, '_')}`;
  const ui = useCommentsUi();

  const threads = useThreads(repo).data ?? [];
  const pending = usePendingComments(repo, branch, file.path).data ?? [];
  const open = threads.filter((th) => th.meta.path === file.path && !th.resolved);

  // Saved text, to tell comments on saved text (published now) from unsaved (kept until saved).
  const content = useFileContent(repo, file.path, file.sha).data;
  const savedText = useMemo(
    () =>
      content?.kind === 'text' && fileKind(file.path) === 'markdown'
        ? markdownToText(content.text)
        : '',
    [content, file.path],
  );
  const isSaved = (quote: TextAnchor) => locateAnchor(savedText, quote) !== null;

  const show = (side: SidePanel | null) => {
    setPanel(workspace, file.path, { side });
  };

  const editorComments: EditorComments = {
    items: [
      ...open.flatMap((th) =>
        th.meta.quote ? [{ id: threadId(th.number), quote: th.meta.quote, pending: false }] : [],
      ),
      ...pending.flatMap((c) =>
        c.quote ? [{ id: pendingId(c.id), quote: c.quote, pending: true }] : [],
      ),
    ],
    active: ui.active,
    onActivate: (id) => {
      ui.setActive(id);
      show('comments');
    },
    onComment: (quote) => {
      ui.setComposing({ quote });
      show('comments');
    },
    onPositions: ui.setPositions,
  };

  const toggles = (
    <>
      <CommentsToggle
        open={panel.side === 'comments'}
        count={open.length + pending.length}
        controls={sideId}
        onToggle={() => {
          show(panel.side === 'comments' ? null : 'comments');
        }}
      />
      <HistoryToggle
        open={panel.side === 'history'}
        controls={sideId}
        onToggle={() => {
          show(panel.side === 'history' ? null : 'history');
        }}
      />
    </>
  );

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1">
        <FileBody
          repo={repo}
          branch={branch}
          file={file}
          editable={editable}
          toggle={toggles}
          comments={editorComments}
        />
      </div>
      {panel.side && (
        <>
          <ColumnResizer
            label={t('editor.resizeSide')}
            controls={sideId}
            value={panel.sideWidth}
            min={SIDE_MIN}
            max={SIDE_MAX}
            defaultValue={SIDE_DEFAULT}
            side="right"
            onChange={(sideWidth) => {
              setPanel(workspace, file.path, { sideWidth });
            }}
          />
          {panel.side === 'history' ? (
            <HistoryPanel
              id={sideId}
              repo={repo}
              branch={branch}
              path={file.path}
              width={panel.sideWidth}
              onClose={() => {
                show(null);
              }}
            />
          ) : (
            <CommentsPanel
              id={sideId}
              repo={repo}
              branch={branch}
              path={file.path}
              width={panel.sideWidth}
              ui={ui}
              isSaved={isSaved}
              onClose={() => {
                show(null);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function FileBody({
  repo,
  branch,
  file,
  editable,
  toggle,
  comments,
}: EditorPaneProps & { toggle: ReactNode; comments: EditorComments }) {
  const { t } = useTranslation();
  const content = useFileContent(repo, file.path, file.sha);

  if (content.isPending) {
    return (
      <div className="p-8">
        <Loading />
      </div>
    );
  }
  if (content.isError) {
    return (
      <div className="max-w-lg p-8">
        <Notice tone="change">{t('editor.loadError')}</Notice>
      </div>
    );
  }
  if (isFormatFile(file.path) && content.data.kind === 'text') {
    return (
      <FormatEditor
        repo={repo}
        branch={branch}
        file={file}
        text={content.data.text}
        toggle={toggle}
      />
    );
  }
  if (isViewFile(file.path) && content.data.kind === 'text') {
    return (
      <ViewEditor
        repo={repo}
        branch={branch}
        file={file}
        text={content.data.text}
        toggle={toggle}
      />
    );
  }
  if (!editable || content.data.kind !== 'text') {
    return <FileViewer content={content.data} editable={editable} toggle={toggle} />;
  }
  return (
    <MarkdownEditor
      repo={repo}
      branch={branch}
      file={file}
      original={content.data.text}
      toggle={toggle}
      comments={comments}
    />
  );
}

function isConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 409;
}

function MarkdownEditor({
  repo,
  branch,
  file,
  original,
  toggle,
  comments,
}: {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  original: string;
  toggle: ReactNode;
  comments: EditorComments;
}) {
  const { t } = useTranslation();
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  // The file as the editor would write it back untouched; opening a file never counts as a change.
  const baseline = useMemo(() => normalizeMarkdown(original), [original]);
  const draft = useDraft({ ...repo, branch, path: file.path }, baseline, file.sha);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const commentActions = useCommentActions(repo, branch, file.path);
  const [unpublished, setUnpublished] = useState(0);
  // Versions saved from this tab: when the tree catches up with them, they are not news.
  const ownSaves = useRef(new Set<string>());
  const { incoming, dismiss } = useIncomingVersions({
    repo,
    branch,
    file,
    baseline,
    draft,
    ownSaves,
  });
  const [resolving, setResolving] = useState(false);
  const schema = useFolderSchema(repo, branch, file.path);
  const openFile = useOpenFile();
  // What needs choosing, against the unsaved text as it is now.
  const choiceBlocks =
    incoming.kind === 'choices' && draft.text !== undefined
      ? mergeDocument(incoming.base, draft.text, incoming.theirs)
      : null;

  const save = useMutation({
    mutationFn: (message: string) =>
      saveVersion(github, repo, {
        path: file.path,
        branch,
        text: draft.text ?? '',
        baseSha: draft.baseSha,
        message,
      }),
    onError: (error) => {
      // Someone saved meanwhile: fetch their version so it can be combined with these changes.
      if (isConflict(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.tree(repo, branch) });
      }
    },
    onSuccess: async (saved) => {
      ownSaves.current.add(saved.fileSha);
      const text = draft.text ?? '';
      // Seed the cache so the new version shows without a refetch flash.
      queryClient.setQueryData<FileContent>(queryKeys.blob(repo, saved.fileSha), {
        kind: 'text',
        path: file.path,
        sha: saved.fileSha,
        text,
      });
      await draft.clear();
      setDialogOpen(false);
      // Comments made on the unsaved text can now point at a saved version.
      const { failed } = await commentActions.publishPending(saved.commitSha);
      track('version_saved', { publish_failed_comments: failed });
      setUnpublished(failed);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(repo, branch, file.path) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.tree(repo, branch) });
    },
  });

  const canSave = draft.status !== 'clean' && incoming.kind !== 'choices';
  const openSave = () => {
    save.reset();
    setDialogOpen(true);
  };

  // ⌘S saves a version of the document in the visible tab (inactive tabs stay mounted, hidden).
  // It never falls through to the browser's "save page".
  const rootRef = useRef<HTMLDivElement>(null);
  const openSaveRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    openSaveRef.current = canSave ? openSave : null;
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

  if (!draft.ready || draft.text === undefined) {
    return (
      <div className="p-8">
        <Loading />
      </div>
    );
  }

  const dirty = draft.status !== 'clean';
  const statusLabel =
    draft.status === 'clean'
      ? t('editor.upToDate')
      : draft.status === 'dirty'
        ? t('editor.unsaved')
        : t('editor.savedLocally');

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-rule px-4">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-meta" aria-live="polite">
          <span
            aria-hidden="true"
            className={`size-1.5 rounded-full ${dirty ? 'bg-rubric' : 'bg-rule-strong'}`}
          />
          <span className={dirty ? 'text-ink' : 'text-ink-faint'}>{statusLabel}</span>
        </p>
        {dirty && (
          <Button
            variant="quiet"
            title={t('editor.discard')}
            onClick={() => {
              track('draft_discarded');
              // Comments on the discarded text go with it.
              void Promise.all([draft.clear(), commentActions.discardPending()]).then(() => {
                // Reload the editor with the saved text.
                setEditorKey((k) => k + 1);
              });
            }}
          >
            <UndoIcon />
            <span className="hidden lg:inline">{t('editor.discard')}</span>
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!canSave}
          aria-keyshortcuts={ariaShortcut(SHORTCUTS.saveVersion)}
          title={`${t('editor.saveVersion')} (${shortcutLabel(SHORTCUTS.saveVersion)})`}
          onClick={openSave}
        >
          <SaveIcon />
          {t('editor.saveVersion')}
        </Button>
        {toggle}
      </div>

      {unpublished > 0 && (
        <div className="border-b border-rule px-4 py-2">
          <Notice
            tone="change"
            action={
              <Button
                variant="quiet"
                onClick={() => {
                  void commentActions.publishPending(file.sha).then(({ failed }) => {
                    setUnpublished(failed);
                  });
                }}
              >
                {t('common.retry')}
              </Button>
            }
          >
            {t('comments.publishFailed', { count: unpublished })}
          </Notice>
        </div>
      )}

      {incoming.kind === 'choices' && (
        <div className="border-b border-rule px-4 py-2">
          <Notice
            tone="change"
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setResolving(true);
                }}
              >
                {t('incoming.resolve')}
              </Button>
            }
          >
            {t('incoming.choices', { name: incoming.by ?? t('incoming.someone') })}
          </Notice>
        </div>
      )}
      {(incoming.kind === 'updated' || incoming.kind === 'combined') && (
        <div className="border-b border-rule px-4 py-2">
          <Notice
            action={
              <Button variant="quiet" size="xs" onClick={dismiss}>
                {t('incoming.dismiss')}
              </Button>
            }
          >
            {t(`incoming.${incoming.kind}`, { name: incoming.by ?? t('incoming.someone') })}
          </Notice>
        </div>
      )}

      <div className="min-h-0 flex-1 bg-paper-raised">
        <WysiwygEditor
          documentPath={file.path}
          key={`${file.path}:${file.sha}:${editorKey}:${draft.generation}`}
          initialText={draft.text}
          label={t('editor.documentLabel')}
          onChange={draft.update}
          comments={comments}
          schema={schema}
          onOpenFormat={openFile}
        />
      </div>

      {incoming.kind === 'choices' && (
        <ResolveDialog
          open={resolving}
          mineLabel={t('incoming.dialog.mine')}
          theirsLabel={t('incoming.dialog.theirs', { name: incoming.by ?? t('incoming.someone') })}
          body={t('incoming.dialog.body', { name: incoming.by ?? t('incoming.someone') })}
          items={[
            {
              kind: 'text',
              path: file.path,
              blocks: choiceBlocks?.kind === 'choices' ? choiceBlocks.blocks : [],
            },
          ]}
          onCancel={() => {
            setResolving(false);
          }}
          onApply={([choices = []]) => {
            const text =
              choiceBlocks?.kind === 'choices'
                ? resolveDocument(choiceBlocks.blocks, choices)
                : (choiceBlocks?.text ?? draft.text ?? '');
            setResolving(false);
            void draft.rebase(text, incoming.sha).then(dismiss);
          }}
        />
      )}

      <SaveVersionDialog
        open={dialogOpen}
        fileName={file.name}
        saving={save.isPending}
        error={
          save.isError ? (isConflict(save.error) ? t('save.conflict') : t('save.error')) : null
        }
        onCancel={() => {
          setDialogOpen(false);
        }}
        onConfirm={(message) => {
          save.mutate(message);
        }}
      />
    </div>
  );
}
