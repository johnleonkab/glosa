import { useTranslation } from 'react-i18next';
import { useFileContent } from '../../app/queries';
import type { ChangedFile, FileEntry } from '../../core/github/drafts.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { documentChanges } from '../../core/markdown/changes.ts';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { isTextFile } from './useCombine';
import { WordDiff } from './WordDiff';

interface FileChangesProps {
  repo: RepoRef;
  file: ChangedFile;
  before: FileEntry | undefined;
  after: FileEntry | undefined;
}

const textOf = (content: ReturnType<typeof useFileContent>['data']) =>
  content?.kind === 'text' ? content.text : '';

/** What changed in one file, paragraph by paragraph, with the changed words marked. */
export function FileChanges({ repo, file, before, after }: FileChangesProps) {
  const { t } = useTranslation();
  const old = useFileContent(repo, file.previousPath ?? file.path, before?.sha);
  const now = useFileContent(repo, file.path, after?.sha);

  if (!isTextFile(file.path)) {
    return <Notice>{t(`review.whole.${file.change}`)}</Notice>;
  }
  if ((before && old.isPending) || (after && now.isPending)) return <Loading />;
  if (old.isError || now.isError) return <Notice tone="change">{t('review.fileError')}</Notice>;

  const rows = documentChanges(textOf(old.data), textOf(now.data));
  if (rows.length === 0) return <Notice>{t('review.noTextChanges')}</Notice>;

  return (
    <ol className="space-y-3 font-serif text-ui">
      {rows.map((row, i) => {
        switch (row.kind) {
          case 'gap':
            return (
              <li key={i} className="font-sans text-meta text-ink-faint">
                · · · {t('review.unchanged', { count: row.count })}
              </li>
            );
          case 'same':
            return (
              <li key={i} className="whitespace-pre-wrap break-words text-ink-muted">
                {row.text}
              </li>
            );
          case 'added':
            return (
              <li
                key={i}
                className="whitespace-pre-wrap break-words border-l-2 border-note bg-note-wash py-0.5 pl-3 text-ink"
              >
                <span className="sr-only">{t('changes.added')}: </span>
                {row.text}
              </li>
            );
          case 'removed':
            return (
              <li
                key={i}
                className="whitespace-pre-wrap break-words border-l-2 border-rule-strong pl-3 text-ink-faint line-through"
              >
                <span className="sr-only">{t('changes.removed')}: </span>
                {row.text}
              </li>
            );
          case 'changed':
            return (
              <li
                key={i}
                className="whitespace-pre-wrap break-words border-l-2 border-note pl-3 text-ink"
              >
                <WordDiff before={row.before} after={row.after} />
              </li>
            );
        }
      })}
    </ol>
  );
}
