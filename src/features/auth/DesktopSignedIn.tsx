import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { Notice } from '../../ui/Notice';
import { Wordmark } from '../../ui/Wordmark';

/**
 * Where the browser lands after signing in for the desktop app: the app already has what it
 * needs, so this page only says to go back to it (or that it didn't work).
 */
export function DesktopSignedIn() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const failed = params.has('error');

  return (
    <div className="min-h-full bg-paper">
      <header className="flex items-center justify-between px-6 py-5 md:px-12">
        <Wordmark />
        <LanguageSwitcher />
      </header>
      <main className="max-w-xl px-6 pt-8 md:px-12 md:pt-20 lg:pl-[12vw]">
        <h1 className="font-serif text-title font-normal">
          {failed ? t('desktop.done.failedTitle') : t('desktop.done.title')}
        </h1>
        {failed ? (
          <div className="mt-6">
            <Notice tone="change">{t('desktop.done.failedBody')}</Notice>
          </div>
        ) : (
          <p className="mt-4 font-serif text-lede text-ink-muted">{t('desktop.done.body')}</p>
        )}
      </main>
    </div>
  );
}
