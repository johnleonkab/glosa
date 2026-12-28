import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRecap, type RecapSource } from '../../app/queries';
import type { RepoRef } from '../../core/github/types.ts';
import { recapRange } from '../../core/recap/range.ts';
import { RecapError } from '../../core/recap/types.ts';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { useDraftName } from '../drafts/labels';

interface RecapDialogProps {
  repo: RepoRef;
  defaultBranch: string;
  /** When the previous visit ended; null when this is the first. */
  since: number | null;
  onClose: () => void;
}

function Sources({ sources }: { sources: RecapSource[] }) {
  const { t } = useTranslation();
  if (sources.length === 0) return null;
  return (
    <ul aria-label={t('recap.sources')} className="mt-1.5 space-y-0.5">
      {sources.map((s) => (
        <li key={s.id} className="truncate text-meta">
          <a
            href={s.url}
            target="_blank"
            rel="noreferrer"
            title={s.title}
            className="text-lapis underline-offset-2 hover:underline"
          >
            {s.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The recap and, always in sight, the stretch of time it covers. */
export function RecapDialog({ repo, defaultBranch, since, onClose }: RecapDialogProps) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Fixed while the dialog is open: coming back to it later doesn't change what it shows.
  const [start] = useState(since);
  const [openedAt] = useState(() => Date.now());
  const [mode, setMode] = useState<'visit' | 'week'>('visit');
  const recap = useRecap(repo, defaultBranch, mode, start, useDraftName(defaultBranch));

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const range = recap.data?.range ?? recapRange(mode, start, openedAt);
  const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  // With a visit in the last week there are two stretches to choose from; otherwise, only one.
  const shorter = recapRange('visit', start, openedAt).reason === 'visit';
  const summary = recap.data?.summary;
  const sources = recap.data?.sources ?? [];
  const reason = recap.error instanceof RecapError ? recap.error.reason : 'github';

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto flex max-h-[calc(100vh-2rem)] w-[min(42rem,calc(100vw-2rem))] flex-col rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="border-b border-rule px-6 pb-4 pt-6">
        <h2 id={titleId} className="font-serif text-lede font-medium">
          {t('recap.title')}
        </h2>
        <p className="mt-1 text-ui text-ink">{format.formatRange(range.from, range.to)}</p>
        <p className="mt-0.5 text-meta text-ink-muted">{t(`recap.range.${range.reason}`)}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6" aria-busy={recap.isFetching}>
        {recap.isFetching && <Loading label={t('recap.working')} />}
        {recap.isError && !recap.isFetching && (
          <Notice tone="change">{t(`recap.error.${reason}`)}</Notice>
        )}
        {recap.data && !summary && !recap.isFetching && (
          <p className="text-ui text-ink-muted">{t('recap.nothing')}</p>
        )}
        {summary && (
          <>
            <p className="font-serif text-body">{summary.overview}</p>
            <ul className="divide-y divide-rule border-t border-rule">
              {summary.points.map((point, index) => (
                <li key={index} className="py-4 last:pb-0">
                  <h3 className="text-ui font-semibold">{point.title}</h3>
                  <p className="mt-1 text-ui text-ink-muted">{point.detail}</p>
                  <Sources sources={sources.filter((s) => point.sources.includes(s.id))} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="space-y-3 border-t border-rule px-6 py-4">
        <p className="text-meta text-ink-muted">{t('recap.ai')}</p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {shorter && (
            <Button
              variant="quiet"
              className="mr-auto"
              onClick={() => {
                setMode(mode === 'visit' ? 'week' : 'visit');
              }}
            >
              {mode === 'visit' ? t('recap.seeWeek') : t('recap.seeVisit')}
            </Button>
          )}
          <Button
            variant="outline"
            disabled={recap.isFetching}
            onClick={() => {
              void recap.refetch();
            }}
          >
            {recap.isError ? t('recap.retry') : t('recap.refresh')}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t('recap.close')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
