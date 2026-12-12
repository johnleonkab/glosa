import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePublicConfig, useRepos } from '../../app/queries';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { AppHeader } from '../workspace/AppHeader';
import { CreateSpaceDialog } from './CreateSpaceDialog';
import { NewSpaceTile } from './NewSpaceTile';
import { SpaceFolder } from './SpaceFolder';

export function RepoPicker() {
  const { t } = useTranslation();
  const repos = useRepos();
  const config = usePublicConfig();
  const installUrl = config.data?.githubAppInstallUrl;
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex min-h-full flex-col bg-paper">
      <AppHeader />
      <main className="w-full max-w-6xl px-6 pb-16 pt-10 md:px-12 lg:pl-[12vw]">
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
            <div className="mb-8 max-w-md">
              <p className="font-serif text-lede text-ink-muted">{t('repos.empty')}</p>
              {installUrl && (
                <a href={installUrl} className={`${buttonClass('quiet')} mt-3 -ml-2`}>
                  {t('repos.grantAccess')}
                </a>
              )}
            </div>
          )}
          {repos.data && (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-6 gap-y-8">
              <li>
                <NewSpaceTile
                  onClick={() => {
                    setCreating(true);
                  }}
                />
              </li>
              {repos.data.map((r) => (
                <li key={r.id}>
                  <SpaceFolder repo={r} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <CreateSpaceDialog
        open={creating}
        onClose={() => {
          setCreating(false);
        }}
      />
    </div>
  );
}
