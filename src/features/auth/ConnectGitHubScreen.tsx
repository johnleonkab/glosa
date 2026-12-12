import { Trans, useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { Button } from '../../ui/Button';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { Notice } from '../../ui/Notice';
import { Wordmark } from '../../ui/Wordmark';

export function ConnectGitHubScreen({ name, expired }: { name: string; expired?: boolean }) {
  const { t } = useTranslation();
  const { auth } = usePlatform();

  return (
    <div className="min-h-full bg-paper">
      <header className="flex items-center justify-between px-6 py-5 md:px-12">
        <Wordmark />
        <LanguageSwitcher />
      </header>
      <main className="max-w-xl px-6 pt-8 md:px-12 md:pt-20 lg:pl-[12vw]">
        <h1 className="font-serif text-title font-normal">{t('auth.connectTitle')}</h1>
        {expired && (
          <div className="mt-6">
            <Notice tone="change">{t('auth.reauth')}</Notice>
          </div>
        )}
        <p className="mt-4 font-serif text-lede text-ink-muted">
          {t('auth.connectBody', { name })}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button
            variant="primary"
            onClick={() => {
              auth.signIn('github');
            }}
          >
            {t('auth.connectAction')}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              void auth.signOut().then(() => {
                window.location.assign('/');
              });
            }}
          >
            {t('auth.signOut')}
          </Button>
        </div>
        <p className="mt-10 text-meta text-ink-faint">
          <Trans
            i18nKey="auth.noAccount"
            components={[
              // eslint-disable-next-line jsx-a11y/anchor-has-content -- text comes from the translation
              <a
                key="signup"
                href="https://github.com/signup"
                target="_blank"
                rel="noreferrer"
                className="text-lapis underline underline-offset-2"
              />,
            ]}
          />
        </p>
      </main>
    </div>
  );
}
