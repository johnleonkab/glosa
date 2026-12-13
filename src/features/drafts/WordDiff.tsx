import { diffWordsWithSpace } from 'diff';
import { useTranslation } from 'react-i18next';

/** Text with what changed since `before` marked: added words in blue pencil, removed struck out. */
export function WordDiff({ before, after }: { before: string; after: string }) {
  const { t } = useTranslation();
  if (before === '' || before === after) return <>{after}</>;
  return (
    <>
      {diffWordsWithSpace(before, after).map((part, i) =>
        part.added ? (
          <ins
            key={i}
            className="rounded-sm bg-note-wash text-ink no-underline"
            title={t('changes.added')}
          >
            {part.value}
          </ins>
        ) : part.removed ? (
          <del key={i} className="text-ink-faint" title={t('changes.removed')}>
            {part.value}
          </del>
        ) : (
          <span key={i}>{part.value}</span>
        ),
      )}
    </>
  );
}
