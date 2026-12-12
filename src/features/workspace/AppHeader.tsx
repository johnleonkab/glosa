import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { useSession } from '../../app/queries';
import { LanguageSwitcher } from '../../ui/LanguageSwitcher';
import { MenuButton } from '../../ui/MenuButton';
import { shortcut } from '../../ui/shortcuts';
import { Wordmark } from '../../ui/Wordmark';

export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { auth } = usePlatform();
  const session = useSession().data;
  const github = session?.github;
  const google = session?.google;
  const avatar = github?.avatarUrl ?? google?.picture ?? null;
  const name = github?.login ?? google?.name ?? google?.email ?? '';

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-rule bg-paper px-4">
      <Link to="/" className="shrink-0 rounded-sm px-1">
        <Wordmark />
      </Link>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <LanguageSwitcher />
      {(github ?? google) && (
        <MenuButton
          label={t('settings.menu', { name })}
          items={[
            {
              id: 'settings',
              label: `${t('settings.title')}  ${shortcut(',')}`,
              onSelect: () => void navigate('/settings'),
            },
            {
              id: 'signout',
              label: t('auth.signOut'),
              onSelect: () => {
                void auth.signOut().then(() => {
                  window.location.assign('/');
                });
              },
            },
          ]}
          className="flex items-center gap-2 rounded-sm py-1 pl-1 pr-2 hover:bg-paper-sunken aria-expanded:bg-paper-sunken"
        >
          {avatar ? (
            <img
              src={avatar}
              alt=""
              width={24}
              height={24}
              className="size-6 rounded-sm border border-rule"
            />
          ) : (
            <span className="grid size-6 place-items-center rounded-sm border border-rule text-meta">
              {name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="hidden font-mono text-meta text-ink-muted sm:inline">{name}</span>
        </MenuButton>
      )}
    </header>
  );
}
