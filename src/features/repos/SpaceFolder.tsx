import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useReadmePreview } from '../../app/queries';
import type { RepoSummary } from '../../core/github/types.ts';
import { useInView } from '../../ui/useInView';

/**
 * A space drawn as a folder, with a sheet of paper peeking out: the start of its README.
 * The README is only fetched once the folder scrolls into view.
 */
export function SpaceFolder({ repo }: { repo: RepoSummary }) {
  const { t, i18n } = useTranslation();
  const { ref, inView } = useInView<HTMLAnchorElement>();
  const preview = useReadmePreview(repo, inView);
  const dateFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' });
  const sheet = preview.data;

  return (
    <Link ref={ref} to={`/${repo.owner}/${repo.repo}`} className="group block rounded-md">
      {/* The folder: a tab on top of a body, with the sheet inside. */}
      <div aria-hidden="true" className="relative pt-3">
        <span className="absolute left-0 top-0 h-3.5 w-20 rounded-t-md border border-b-0 border-rule bg-paper-sunken transition-colors duration-100 group-hover:border-rule-strong" />
        <div className="relative h-40 rounded-md rounded-tl-none border border-rule bg-paper-sunken px-3 pt-3 transition-colors duration-100 group-hover:border-rule-strong">
          <div className="h-full overflow-hidden rounded-t-sm border border-b-0 border-rule bg-paper-raised px-3.5 pt-3">
            {sheet?.title ? (
              <p className="line-clamp-2 font-serif text-ui font-medium leading-snug text-ink">
                {sheet.title}
              </p>
            ) : (
              <p className="font-serif text-ui italic text-ink-muted">{repo.repo}</p>
            )}
            {sheet && sheet.lines.length > 0 ? (
              <div className="mt-1.5 space-y-1">
                {sheet.lines.map((line, i) => (
                  <p
                    key={i}
                    className="line-clamp-2 font-serif text-[0.6875rem] leading-snug text-ink-muted"
                  >
                    {line}
                  </p>
                ))}
              </div>
            ) : (
              /* No README (or not loaded yet): faint ruled lines, like an empty page. */
              <div className="mt-3 space-y-2">
                <span className="block h-1 w-11/12 rounded-sm bg-rule" />
                <span className="block h-1 w-4/5 rounded-sm bg-rule" />
                <span className="block h-1 w-3/5 rounded-sm bg-rule" />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-2.5 px-0.5">
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 truncate font-serif text-lede leading-tight group-hover:underline group-hover:decoration-lapis group-hover:underline-offset-4">
            {repo.repo}
          </p>
          {repo.private && (
            <span className="shrink-0 rounded-sm border border-rule-strong px-1 text-[0.6875rem] font-semibold leading-4 text-ink-muted">
              {t('repos.private')}
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-meta text-ink-faint">
          {repo.updatedAt
            ? t('spaces.ownerUpdated', {
                owner: repo.owner,
                date: dateFmt.format(new Date(repo.updatedAt)),
              })
            : repo.owner}
        </p>
        {repo.description && (
          <p className="mt-1 line-clamp-2 text-meta text-ink-muted">{repo.description}</p>
        )}
      </div>
    </Link>
  );
}
