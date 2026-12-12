import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { SourceLink } from '../../ui/SourceLink';
import { Wordmark } from '../../ui/Wordmark';

/** Header shared by the public pages (landing, self-hosting guide). */
export function PublicHeader({ signInHref = '/#entrar' }: { signInHref?: string }) {
  const { t } = useTranslation();
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5 md:px-10">
      <Link to="/" className="rounded-sm" aria-label={t('landing.home')}>
        <Wordmark />
      </Link>
      <nav aria-label={t('landing.nav')} className="flex items-center gap-1 sm:gap-3">
        <Link
          to="/self-hosting"
          className="hidden rounded-sm px-2 py-1 text-ui text-ink-muted hover:text-ink sm:inline"
        >
          {t('landing.selfHostLink')}
        </Link>
        <LanguageSwitcher />
        <a
          href={signInHref}
          className="rounded-sm px-2 py-1 text-ui font-medium text-ink hover:bg-paper-sunken"
        >
          {t('landing.signIn')}
        </a>
      </nav>
    </header>
  );
}

export function PublicFooter() {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-meta text-ink-muted md:px-10">
        <Wordmark />
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{t('landing.footer')}</span>
          <Link to="/self-hosting" className="rounded-sm text-lapis hover:underline">
            {t('landing.selfHostLink')}
          </Link>
          <SourceLink />
        </p>
      </div>
    </footer>
  );
}
