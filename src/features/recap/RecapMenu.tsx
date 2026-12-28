import { useTranslation } from 'react-i18next';
import { useRecapAvailable } from '../../app/queries';
import type { RepoRef } from '../../core/github/types.ts';
import { track } from '../../platform/web/analytics';
import { RecapIcon } from '../../ui/icons';
import { RecapDialog } from './RecapDialog';
import { useVisit } from './useVisit';

interface RecapMenuProps {
  repo: RepoRef;
  defaultBranch: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * "What changed", in the header: a recap written by AI of what happened in the space since the
 * last visit. Nothing is read or sent until the person opens it. Narrow headers have no room for
 * the button: there it opens from quick open.
 */
export function RecapMenu({ repo, defaultBranch, open, onOpenChange }: RecapMenuProps) {
  const { t } = useTranslation();
  // Visits count even where recaps are off, so turning them on later starts from the right place.
  const since = useVisit(repo);
  if (!useRecapAvailable()) return null;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('recap.title')}
        title={t('recap.hint')}
        onClick={() => {
          track('recap_opened');
          onOpenChange(true);
        }}
        className="hidden h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-sm text-meta text-ink-muted transition-colors duration-100 hover:bg-paper-sunken hover:text-ink sm:flex lg:px-2"
      >
        <RecapIcon />
        <span className="hidden lg:inline">{t('recap.title')}</span>
      </button>
      {open && (
        <RecapDialog
          repo={repo}
          defaultBranch={defaultBranch}
          since={since}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      )}
    </>
  );
}
