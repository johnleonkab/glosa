import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { usePublicConfig } from '../../app/queries';
import { Button } from '../../ui/Button';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { Notice } from '../../ui/Notice';
import { Wordmark } from '../../ui/Wordmark';

/**
 * Laid out like a manuscript page: the text block on the left, a gloss in the margin.
 * Deliberately not a centered card.
 */
export function SignInScreen() {
  const { t } = useTranslation();
  const { auth } = usePlatform();
  const config = usePublicConfig();
  const [params] = useSearchParams();
  const authError = params.get('authError');

  return (
    <div className="min-h-full bg-paper">
      <header className="flex items-center justify-between px-6 py-5 md:px-12">
        <Wordmark />
        <LanguageSwitcher />
      </header>

      <main className="grid gap-12 px-6 pb-16 pt-8 md:grid-cols-[minmax(0,40rem)_14rem] md:gap-16 md:px-12 md:pt-20 lg:pl-[12vw]">
        <div>
          <h1 className="font-serif text-display font-normal tracking-tight text-balance">
            {t('app.tagline')}
          </h1>

          <section aria-labelledby="signin-title" className="mt-14 max-w-sm">
            <h2 id="signin-title" className="text-ui font-semibold">
              {t('auth.title')}
            </h2>

            {authError && (
              <div className="mt-4">
                <Notice tone="change">{t('auth.error')}</Notice>
              </div>
            )}

            <div className="mt-5 flex flex-col items-stretch gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  auth.signIn('github', '/');
                }}
              >
                {t('auth.withGitHub')}
              </Button>
              {config.data?.googleEnabled && (
                <Button
                  variant="outline"
                  onClick={() => {
                    auth.signIn('google', '/');
                  }}
                >
                  {t('auth.withGoogle')}
                </Button>
              )}
            </div>

            <p className="mt-6 text-meta text-ink-faint">{t('auth.storageNote')}</p>
          </section>
        </div>

        <aside
          aria-hidden="true"
          className="hidden border-l border-rule pl-4 pt-3 font-serif text-ui italic leading-relaxed text-ink-muted md:block"
        >
          <Trans
            i18nKey="app.gloss"
            components={[<span key="term" className="not-italic text-rubric" />]}
          />
        </aside>
      </main>
    </div>
  );
}
