import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { usePublicConfig, useRepos } from '../../app/queries';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { AppHeader } from '../workspace/AppHeader';

export function RepoPicker() {
  const { t, i18n } = useTranslation();
  const repos = useRepos();
  const config = usePublicConfig();
  const installUrl = config.data?.githubAppInstallUrl;
  const dateFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' });

  return (
    <div className="flex min-h-full flex-col bg-paper">
      <AppHeader />
      <main className="w-full max-w-3xl px-6 pb-16 pt-10 md:px-12 lg:pl-[12vw]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
          <div>
            <h1 className="font-serif text-title font-normal">{t('repos.title')}</h1>
            <p className="mt-1 text-ink-muted">{t('repos.subtitle')}</p>
          </div>
          {installUrl && repos.data && repos.data.length > 0 && (
            <a href={installUrl} className={buttonClass('quiet')}>
              {t('repos.manageAccess')}
            </a>
          )}
        </div>

        <div className="mt-6">
          {repos.isPending && <Loading />}
          {repos.isError && (
            <Notice
              tone="change"
              action={
                <Button variant="quiet" onClick={() => void repos.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            >
              {t('repos.loadError')}
            </Notice>
          )}
          {repos.data?.length === 0 && (
            <div className="max-w-md">
              <p className="font-serif text-lede text-ink-muted">{t('repos.empty')}</p>
              {installUrl && (
                <a href={installUrl} className={`${buttonClass('primary')} mt-6`}>
                  {t('repos.grantAccess')}
                </a>
              )}
            </div>
          )}
          {repos.data && repos.data.length > 0 && (
            <ul className="divide-y divide-rule">
              {repos.data.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/${r.owner}/${r.repo}`}
                    className="group grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 py-4 hover:bg-paper-sunken/60 focus-visible:bg-paper-sunken/60"
                  >
                    <span className="font-serif text-lede group-hover:text-rubric">
                      <span className="text-ink-faint">{r.owner} / </span>
                      {r.repo}
                    </span>
                    <span className="self-center font-mono text-meta text-ink-faint">
                      {r.private ? t('repos.private') : ''}
                    </span>
                    {r.description && (
                      <span className="col-span-2 text-ink-muted">{r.description}</span>
                    )}
                    {r.updatedAt && (
                      <span className="col-span-2 font-mono text-meta text-ink-faint">
                        {t('repos.updated', { date: dateFmt.format(new Date(r.updatedAt)) })}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
