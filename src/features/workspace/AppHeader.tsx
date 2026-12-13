import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { useSession } from '../../app/queries';
import { MenuButton } from '../../ui/MenuButton';
import { useHelpStore } from '../../state/help';
import { KeyboardIcon, SearchIcon, SettingsIcon, SignOutIcon } from '../../ui/icons';
import { ariaShortcut, SHORTCUTS, shortcutLabel } from '../../ui/shortcuts';
import { usePaletteStore } from '../../state/palette';
import { Wordmark } from '../../ui/Wordmark';

export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { auth } = usePlatform();
  const setShortcutsOpen = useHelpStore((s) => s.setShortcutsOpen);
  const showPalette = usePaletteStore((s) => s.show);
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
      {(github ?? google) && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-keyshortcuts={ariaShortcut(SHORTCUTS.quickOpen)}
          aria-label={t('palette.title')}
          title={`${t('palette.title')} (${shortcutLabel(SHORTCUTS.quickOpen)})`}
          onClick={() => {
            showPalette();
          }}
          className="flex h-8 shrink-0 items-center gap-2 rounded-sm border border-rule px-2 text-meta text-ink-faint transition-colors duration-100 hover:border-rule-strong hover:text-ink-muted"
        >
          <SearchIcon />
          <span className="hidden md:inline">{t('palette.open')}</span>
          <kbd className="hidden font-sans md:inline">{shortcutLabel(SHORTCUTS.quickOpen)}</kbd>
        </button>
      )}
      {(github ?? google) && (
        <MenuButton
          label={t('settings.menu', { name })}
          items={[
            {
              id: 'settings',
              label: t('settings.title'),
              icon: <SettingsIcon />,
              shortcut: SHORTCUTS.settings,
              onSelect: () => void navigate('/settings'),
            },
            {
              id: 'shortcuts',
              label: t('shortcuts.title'),
              icon: <KeyboardIcon />,
              shortcut: SHORTCUTS.shortcuts,
              onSelect: () => {
                setShortcutsOpen(true);
              },
            },
            {
              id: 'signout',
              label: t('auth.signOut'),
              icon: <SignOutIcon />,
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
          <span className="hidden text-meta text-ink-muted sm:inline">{name}</span>
        </MenuButton>
      )}
    </header>
  );
}
