import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { usePublicConfig } from '../../app/queries';
import { Button } from '../../ui/Button';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { Notice } from '../../ui/Notice';
import { SourceLink } from '../../ui/SourceLink';
import { Wordmark } from '../../ui/Wordmark';
import { Specimen } from './Specimen';

/**
 * What GitHub calls each thing, next to Glosa's name for it. These are GitHub's own words,
 * so they are not translated (and stay out of the locale files, which must stay jargon-free).
 */
const VOCABULARY = [
  { github: 'commit', glosa: 'version' },
  { github: 'branch', glosa: 'draft' },
  { github: 'pull request', glosa: 'proposal' },
  { github: 'issue', glosa: 'comment' },
  { github: 'repository', glosa: 'repository' },
] as const;

function SignInButtons({ id }: { id?: string }) {
  const { t } = useTranslation();
  const { auth } = usePlatform();
  const config = usePublicConfig();
  return (
    <div id={id} className="flex flex-wrap items-center gap-3">
      <Button
        variant="primary"
        className="h-10 px-5"
        onClick={() => {
          auth.signIn('github', '/');
        }}
      >
        {t('auth.withGitHub')}
      </Button>
      {config.data?.googleEnabled && (
        <Button
          variant="outline"
          className="h-10 px-5"
          onClick={() => {
            auth.signIn('google', '/');
          }}
        >
          {t('auth.withGoogle')}
        </Button>
      )}
    </div>
  );
}

/** The front page for people who aren't signed in: what Glosa is, shown with Glosa itself. */
export function Landing() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const authError = params.get('authError');

  return (
    <div className="min-h-full bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 md:px-10">
        <Wordmark />
        <div className="flex items-center gap-4">
          <LanguageSwitcher />
          <a
            href="#entrar"
            className="rounded-sm px-2 py-1 text-ui font-medium text-ink hover:bg-paper-sunken"
          >
            {t('landing.signIn')}
          </a>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-start gap-12 px-6 pb-20 pt-8 md:px-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16 lg:pt-16">
          <div className="lg:pt-6">
            <h1 className="font-serif text-[2.5rem] font-medium leading-[1.08] tracking-[-0.015em] text-balance sm:text-[3.25rem]">
              {t('landing.title')}
            </h1>
            <p className="mt-6 max-w-[34rem] font-serif text-lede text-ink-muted">
              {t('landing.body')}
            </p>

            {authError && (
              <div className="mt-6">
                <Notice tone="change">{t('auth.error')}</Notice>
              </div>
            )}

            <div className="mt-8">
              <SignInButtons id="entrar" />
              <p className="mt-4 text-meta text-ink-muted">
                <Trans
                  i18nKey="landing.githubNote"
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
            </div>
          </div>

          <Specimen />
        </section>

        <section
          aria-labelledby="vocabulary-title"
          className="border-t border-rule bg-paper-raised"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:px-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
            <div>
              <h2 id="vocabulary-title" className="font-serif text-title font-medium">
                {t('landing.vocabulary.title')}
              </h2>
              <p className="mt-3 font-serif text-lede text-ink-muted">
                {t('landing.vocabulary.body')}
              </p>
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule-strong text-meta text-ink-muted">
                  <th scope="col" className="py-2 pr-6 font-semibold">
                    {t('landing.vocabulary.github')}
                  </th>
                  <th scope="col" className="py-2 pr-6 font-semibold">
                    {t('landing.vocabulary.glosa')}
                  </th>
                  <th scope="col" className="hidden py-2 font-semibold sm:table-cell">
                    {t('landing.vocabulary.meaning')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {VOCABULARY.map((row) => (
                  <tr key={row.github} className="border-b border-rule align-top">
                    <td className="py-3.5 pr-6 font-mono text-meta text-ink-muted">{row.github}</td>
                    <th scope="row" className="py-3 pr-6 font-serif text-lede font-medium text-ink">
                      {t(`landing.vocabulary.terms.${row.glosa}`)}
                    </th>
                    <td className="hidden py-3.5 text-ui text-ink-muted sm:table-cell">
                      {t(`landing.vocabulary.meanings.${row.glosa}`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="own-title" className="border-t border-rule">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:px-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
            <h2 id="own-title" className="font-serif text-title font-medium">
              {t('landing.own.title')}
            </h2>
            <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-3">
              {(['database', 'markdown', 'openSource'] as const).map((key) => (
                <div key={key}>
                  <dt className="font-semibold text-ink">{t(`landing.own.${key}.title`)}</dt>
                  <dd className="mt-2 text-ink-muted">
                    {t(`landing.own.${key}.body`)}
                    {key === 'openSource' && (
                      <>
                        {' '}
                        <SourceLink />
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-t border-rule bg-paper-raised">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-16 md:px-10 lg:flex-row lg:items-center lg:justify-between">
            <p className="max-w-xl font-serif text-lede text-ink">{t('landing.final')}</p>
            <SignInButtons />
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-meta text-ink-muted md:px-10">
        <Wordmark />
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{t('landing.footer')}</span>
          <SourceLink />
        </p>
      </footer>
    </div>
  );
}
