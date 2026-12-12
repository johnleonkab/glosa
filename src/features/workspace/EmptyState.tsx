import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { DocumentIcon, FolderIcon } from '../../ui/icons';

interface EmptyStateProps {
  repoName: string;
  hasFiles: boolean;
  onNewDocument: () => void;
  onNewFolder: () => void;
}

/** Shown when no document is open: what this place is, and the two ways to start. */
export function EmptyState({ repoName, hasFiles, onNewDocument, onNewFolder }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <div className="h-full overflow-y-auto bg-paper-raised">
      <div className="grid gap-10 px-6 pb-16 pt-16 md:grid-cols-[minmax(0,34rem)_12rem] md:px-16 md:pt-24">
        <div>
          <p className="font-mono text-meta uppercase tracking-wide text-ink-faint">{repoName}</p>
          <h1 className="mt-3 font-serif text-title font-normal text-balance">
            {t('empty.title')}
          </h1>
          <p className="mt-3 font-serif text-lede text-ink-muted">
            {hasFiles ? t('empty.bodyWithFiles') : t('empty.bodyNoFiles')}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="primary" onClick={onNewDocument}>
              <DocumentIcon />
              {t('create.newDocument')}
            </Button>
            <Button variant="outline" onClick={onNewFolder}>
              <FolderIcon />
              {t('create.newFolder')}
            </Button>
          </div>
        </div>
        <aside className="hidden border-l border-rule pl-4 pt-1 font-serif text-ui italic leading-relaxed text-ink-muted md:block">
          {t('empty.gloss')}
        </aside>
      </div>
    </div>
  );
}
