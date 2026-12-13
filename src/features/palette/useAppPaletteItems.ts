import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { localeNames, locales } from '../../i18n';
import { useHelpStore } from '../../state/help';
import { usePaletteStore, type PaletteItem } from '../../state/palette';
import { useUiStore, type ThemePreference } from '../../state/ui';
import { createElement } from 'react';
import { HomeIcon, KeyboardIcon, SettingsIcon, SignOutIcon, ThemeIcon } from '../../ui/icons';
import { SHORTCUTS } from '../../ui/shortcuts';

/** Actions quick open offers everywhere: settings, shortcuts, spaces, appearance, language. */
export function useAppPaletteItems() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { auth } = usePlatform();
  const setShortcutsOpen = useHelpStore((s) => s.setShortcutsOpen);
  const setTheme = useUiStore((s) => s.setTheme);
  const setSource = usePaletteStore((s) => s.setSource);
  const language = i18n.resolvedLanguage;

  useEffect(() => {
    const icon = (c: typeof HomeIcon) => createElement(c);
    const themes: ThemePreference[] = ['system', 'light', 'dark'];
    const items: PaletteItem[] = [
      {
        id: 'app:spaces',
        group: 'actions',
        label: t('palette.action.spaces'),
        icon: icon(HomeIcon),
        onSelect: () => void navigate('/'),
      },
      {
        id: 'app:settings',
        group: 'actions',
        label: t('settings.title'),
        icon: icon(SettingsIcon),
        shortcut: SHORTCUTS.settings,
        keywords: t('palette.keywords.settings'),
        onSelect: () => void navigate('/settings'),
      },
      {
        id: 'app:shortcuts',
        group: 'actions',
        label: t('shortcuts.title'),
        icon: icon(KeyboardIcon),
        shortcut: SHORTCUTS.shortcuts,
        onSelect: () => {
          setShortcutsOpen(true);
        },
      },
      ...themes.map((theme): PaletteItem => ({
        id: `app:theme:${theme}`,
        group: 'actions',
        label: t('palette.action.theme', { theme: t(`settings.preferences.${theme}`) }),
        icon: icon(ThemeIcon),
        onSelect: () => {
          setTheme(theme);
        },
      })),
      ...locales
        .filter((l) => l !== language)
        .map((l): PaletteItem => ({
          id: `app:language:${l}`,
          group: 'actions',
          label: t('palette.action.language', { language: localeNames[l] }),
          icon: icon(SettingsIcon),
          onSelect: () => void i18n.changeLanguage(l),
        })),
      {
        id: 'app:signout',
        group: 'actions',
        label: t('auth.signOut'),
        icon: icon(SignOutIcon),
        onSelect: () => {
          void auth.signOut().then(() => {
            window.location.assign('/');
          });
        },
      },
    ];
    setSource('app', items);
    return () => {
      setSource('app', null);
    };
  }, [t, i18n, language, navigate, auth, setShortcutsOpen, setTheme, setSource]);
}
