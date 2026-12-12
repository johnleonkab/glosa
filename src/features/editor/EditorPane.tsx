import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useFileContent } from '../../app/queries';
import { saveVersion } from '../../core/github/api.ts';
import type { FileContent, RepoRef, TreeFile } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { FileViewer } from './FileViewer';
import { normalizeMarkdown } from './markdown';
import { SaveVersionDialog } from './SaveVersionDialog';
import { useDraft } from './useDraft';
import { WysiwygEditor } from './WysiwygEditor';

interface EditorPaneProps {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  editable: boolean;
}

export function EditorPane({ repo, branch, file, editable }: EditorPaneProps) {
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
  if (!editable || content.data.kind !== 'text') {
    return <FileViewer content={content.data} editable={editable} />;
  }
  return <MarkdownEditor repo={repo} branch={branch} file={file} original={content.data.text} />;
}

function isConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 409;
}

function MarkdownEditor({
  repo,
  branch,
  file,
  original,
}: {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  original: string;
}) {
  const { t } = useTranslation();
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  // The file as the editor would write it back untouched; opening a file never counts as a change.
  const baseline = useMemo(() => normalizeMarkdown(original), [original]);
  const draft = useDraft({ ...repo, branch, path: file.path }, baseline, file.sha);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  const save = useMutation({
    mutationFn: (message: string) =>
      saveVersion(github, repo, {
        path: file.path,
        branch,
        text: draft.text ?? '',
        baseSha: draft.baseSha,
        message,
      }),
    onSuccess: async (saved) => {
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
      await queryClient.invalidateQueries({ queryKey: queryKeys.tree(repo, branch) });
    },
  });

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
    <div className="flex h-full min-h-0 flex-col">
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
            onClick={() => {
              void draft.clear().then(() => {
                // Reload the editor with the saved text.
                setEditorKey((k) => k + 1);
              });
            }}
          >
            {t('editor.discard')}
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!dirty}
          onClick={() => {
            save.reset();
            setDialogOpen(true);
          }}
        >
          {t('editor.saveVersion')}
        </Button>
      </div>

      {draft.stale && (
        <div className="border-b border-rule px-4 py-2">
          <Notice tone="change">{t('save.conflict')}</Notice>
        </div>
      )}

      <div className="min-h-0 flex-1 bg-paper-raised">
        <WysiwygEditor
          documentPath={file.path}
          key={`${file.path}:${file.sha}:${editorKey}`}
          initialText={draft.text}
          label={t('editor.documentLabel')}
          onChange={draft.update}
        />
      </div>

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
