import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, usePublicConfig, useSession } from '../../app/queries';
import type { SignInProvider } from '../../core/auth/types.ts';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { Notice } from '../../ui/Notice';
import { SettingGroup, SettingRow } from './SettingRow';

export function AccountSection() {
  const { t } = useTranslation();
  const { auth } = usePlatform();
  const queryClient = useQueryClient();
  const session = useSession().data;
  const config = usePublicConfig().data;
  const [confirming, setConfirming] = useState<SignInProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const github = session?.github ?? null;
  const google = session?.google ?? null;
  const name = github?.name ?? google?.name ?? github?.login ?? google?.email ?? '';
  const avatar = github?.avatarUrl ?? google?.picture ?? null;
  const onlyAccount = (provider: SignInProvider) =>
    provider === 'github' ? google === null : github === null;

  const disconnect = async (provider: SignInProvider) => {
    setBusy(true);
    setError(false);
    try {
      await auth.disconnect(provider);
      setConfirming(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.session });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const disconnectControls = (provider: SignInProvider) =>
    confirming === provider ? (
      <>
        <span className="text-meta text-ink-muted">{t('settings.account.confirm')}</span>
        <Button
          variant="quiet"
          disabled={busy}
          onClick={() => {
            setConfirming(null);
          }}
        >
          {t('save.cancel')}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          className="border-rubric text-rubric hover:bg-rubric-wash"
          onClick={() => void disconnect(provider)}
        >
          {t('settings.account.disconnect')}
        </Button>
      </>
    ) : (
      <Button
        variant="outline"
        onClick={() => {
          setConfirming(provider);
        }}
      >
        {t('settings.account.disconnect')}
      </Button>
    );

  return (
    <div>
      <h2 className="font-serif text-title font-normal">{t('settings.account.title')}</h2>
      <p className="mt-1 text-ink-muted">{t('settings.account.subtitle')}</p>

      {error && (
        <div className="mt-6">
          <Notice tone="change">{t('settings.account.error')}</Notice>
        </div>
      )}

      <SettingGroup title={t('settings.account.profile')}>
        <div className="flex items-center gap-4 py-4">
          {avatar ? (
            <img
              src={avatar}
              alt=""
              width={48}
              height={48}
              className="size-12 rounded-md border border-rule"
            />
          ) : (
            <span className="grid size-12 place-items-center rounded-md border border-rule font-serif text-lede text-ink-muted">
              {name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-serif text-lede">{name}</p>
            {google?.email && <p className="truncate text-meta text-ink-muted">{google.email}</p>}
            {github && <p className="truncate text-meta text-ink-muted">@{github.login}</p>}
          </div>
        </div>
      </SettingGroup>

      <SettingGroup title={t('settings.account.connected')}>
        <SettingRow
          title="GitHub"
          description={
            github
              ? t('settings.account.githubConnected', { login: github.login })
              : t('settings.account.githubMissing')
          }
        >
          {github ? (
            <>
              {config && (
                <a
                  href={config.githubAppInstallUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('quiet')}
                >
                  {t('settings.account.manageRepos')}
                </a>
              )}
              {disconnectControls('github')}
            </>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                auth.signIn('github', '/settings/account');
              }}
            >
              {t('settings.account.connect')}
            </Button>
          )}
        </SettingRow>
        {github && confirming === 'github' && (
          <p className="pb-4 text-meta text-ink-muted">
            {onlyAccount('github')
              ? t('settings.account.githubDisconnectLast')
              : t('settings.account.githubDisconnectNote')}
          </p>
        )}

        <SettingRow
          title="Google"
          description={
            google
              ? t('settings.account.googleConnected', { email: google.email ?? google.name ?? '' })
              : config?.googleEnabled
                ? t('settings.account.googleMissing')
                : t('settings.account.googleUnavailable')
          }
        >
          {google
            ? disconnectControls('google')
            : config?.googleEnabled && (
                <Button
                  variant="outline"
                  onClick={() => {
                    auth.signIn('google', '/settings/account');
                  }}
                >
                  {t('settings.account.connect')}
                </Button>
              )}
        </SettingRow>
        {google && confirming === 'google' && onlyAccount('google') && (
          <p className="pb-4 text-meta text-ink-muted">{t('settings.account.lastAccount')}</p>
        )}
      </SettingGroup>

      <SettingGroup title={t('settings.account.session')}>
        <SettingRow title={t('auth.signOut')} description={t('settings.account.signOutNote')}>
          <Button
            variant="outline"
            onClick={() => {
              void auth.signOut().then(() => {
                window.location.assign('/');
              });
            }}
          >
            {t('auth.signOut')}
          </Button>
        </SettingRow>
      </SettingGroup>
    </div>
  );
}
