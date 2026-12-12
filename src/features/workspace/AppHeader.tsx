import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { useSession } from '../../app/queries';
import { Button } from '../../ui/Button';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { Wordmark } from '../../ui/Wordmark';

export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const { auth } = usePlatform();
  const session = useSession();
  const github = session.data?.github;

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-rule bg-paper px-4">
      <Link to="/" className="shrink-0 rounded-sm px-1">
        <Wordmark />
      </Link>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <LanguageSwitcher />
      {github && (
        <div className="flex items-center gap-2">
          <img
            src={github.avatarUrl}
            alt=""
            width={24}
            height={24}
            className="size-6 rounded-sm border border-rule"
          />
          <span className="hidden font-mono text-meta text-ink-muted sm:inline">
            {github.login}
          </span>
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
      )}
    </header>
  );
}
