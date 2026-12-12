import { useTranslation } from 'react-i18next';
import { useDraftPaths, useFileHistory } from '../../app/queries';
import type { HistoryEntry, RepoRef } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { CloseIcon, ExternalIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';

interface HistoryPanelProps {
  id: string;
  repo: RepoRef;
  branch: string;
  path: string;
  width: number;
  onClose: () => void;
}

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** Groups versions by calendar day, keeping their order (newest first). */
function byDay(entries: HistoryEntry[]): { day: Date; entries: HistoryEntry[] }[] {
  const groups: { day: Date; entries: HistoryEntry[] }[] = [];
  for (const entry of entries) {
    const date = new Date(entry.date);
    const last = groups[groups.length - 1];
    if (last && dayKey(last.day) === dayKey(date)) last.entries.push(entry);
    else groups.push({ day: date, entries: [entry] });
  }
  return groups;
}

/**
 * A file's history as a timeline in a side column, like notes in a manuscript's margin:
 * unsaved changes first, then every saved version, newest first, grouped by day.
 */
export function HistoryPanel({ id, repo, branch, path, width, onClose }: HistoryPanelProps) {
  const { t, i18n } = useTranslation();
  const history = useFileHistory(repo, branch, path, true);
  const unsaved = useDraftPaths(repo, branch).data?.has(path) ?? false;
  const lang = i18n.resolvedLanguage;

  const entries = history.data?.pages.flatMap((p) => p.entries) ?? [];
  const latest = entries[0]?.sha;

  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const dayLabel = (day: Date) =>
    dayKey(day) === dayKey(today)
      ? t('history.today')
      : dayKey(day) === dayKey(yesterday)
        ? t('history.yesterday')
        : new Intl.DateTimeFormat(lang, {
            day: 'numeric',
            month: 'long',
            ...(day.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
          }).format(day);
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' });

  return (
    <aside
      id={id}
      aria-label={t('history.title')}
      style={{ width }}
      className="absolute inset-y-0 right-0 z-10 flex max-w-full flex-col border-l border-rule bg-paper md:static md:shrink-0 md:border-l-0"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-rule pl-4 pr-2">
        <h2 className="flex-1 font-mono text-meta uppercase tracking-wide text-ink-faint">
          {t('history.title')}
        </h2>
        <button
          type="button"
          aria-label={t('history.close')}
          title={t('history.close')}
          onClick={onClose}
          className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {history.isPending && <Loading />}
        {history.isError && (
          <Notice
            tone="change"
            action={
              <Button variant="quiet" onClick={() => void history.refetch()}>
                {t('common.retry')}
              </Button>
            }
          >
            {t('history.error')}
          </Notice>
        )}

        {history.isSuccess && (
          <ol className="relative ml-1 border-l border-rule pl-5">
            {unsaved && (
              <li className="relative pb-5">
                <span
                  aria-hidden="true"
                  className="absolute -left-[1.6875rem] top-1.5 size-2.5 rounded-full border-2 border-paper bg-rubric"
                />
                <p className="font-medium text-rubric">{t('history.unsaved')}</p>
                <p className="mt-0.5 text-meta text-ink-muted">{t('history.unsavedNote')}</p>
              </li>
            )}

            {entries.length === 0 && !unsaved && (
              <li className="pb-4 text-ink-faint">{t('history.empty')}</li>
            )}

            {byDay(entries).map((group) => (
              <li key={dayKey(group.day)} className="pb-2">
                <p className="mb-2 font-mono text-meta uppercase tracking-wide text-ink-faint">
                  {dayLabel(group.day)}
                </p>
                <ol>
                  {group.entries.map((entry) => (
                    <li key={entry.sha} className="relative pb-4">
                      <span
                        aria-hidden="true"
                        className={[
                          'absolute -left-[1.6875rem] top-1.5 size-2.5 rounded-full border-2 border-paper',
                          entry.sha === latest ? 'bg-ink' : 'bg-rule-strong',
                        ].join(' ')}
                      />
                      <p className="break-words font-serif text-body leading-snug text-ink">
                        {entry.title || t('history.untitled')}
                      </p>
                      {entry.body && (
                        <p className="mt-1 line-clamp-3 whitespace-pre-line text-meta text-ink-muted">
                          {entry.body}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-ink-muted">
                        {entry.avatarUrl && (
                          <img
                            src={entry.avatarUrl}
                            alt=""
                            width={16}
                            height={16}
                            className="size-4 rounded-sm"
                          />
                        )}
                        <span>{entry.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={entry.date}>{time.format(new Date(entry.date))}</time>
                        {entry.sha === latest && (
                          <span className="rounded-sm border border-rule-strong px-1 font-mono text-[0.625rem] uppercase leading-4 text-ink">
                            {t('history.current')}
                          </span>
                        )}
                      </div>
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 rounded-sm font-mono text-meta text-ink-faint hover:text-lapis"
                      >
                        {entry.sha.slice(0, 7)}
                        <ExternalIcon width={12} height={12} />
                        <span className="sr-only">{t('history.openOnGitHub')}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}

        {history.hasNextPage && (
          <Button
            variant="outline"
            className="mt-2 w-full"
            disabled={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage ? t('common.loading') : t('history.loadMore')}
          </Button>
        )}

        {history.isSuccess && entries.length > 0 && (
          <p className="mt-4 text-meta text-ink-faint">{t('history.renameNote')}</p>
        )}
      </div>
    </aside>
  );
}
