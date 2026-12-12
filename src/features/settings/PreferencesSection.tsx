import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { localeNames, locales, type Locale } from '../../i18n';
import { useUiStore, type ThemePreference } from '../../state/ui';
import { SettingGroup, SettingRow } from './SettingRow';

/* Fixed colors: a preview must show its theme whatever theme is active. Mirrors tokens.css. */
const LIGHT = { paper: '#f5f0e6', ink: '#1e1b16', faint: '#857d6e', rubric: '#a8321c' };
const DARK = { paper: '#18160f', ink: '#ebe4d4', faint: '#7a7364', rubric: '#e06a4f' };

function Page({ colors, style }: { colors: typeof LIGHT; style?: CSSProperties }) {
  return (
    <span className="absolute inset-0 p-2" style={{ background: colors.paper, ...style }}>
      <span className="block h-1.5 w-8 rounded-sm" style={{ background: colors.ink }} />
      <span className="mt-1.5 block h-1 w-12 rounded-sm" style={{ background: colors.faint }} />
      <span className="mt-1 block h-1 w-10 rounded-sm" style={{ background: colors.faint }} />
      <span
        className="absolute bottom-2 right-2 size-1.5 rounded-full"
        style={{ background: colors.rubric }}
      />
    </span>
  );
}

function Preview({ theme }: { theme: ThemePreference }) {
  return (
    <span
      aria-hidden="true"
      className="relative block h-14 w-24 overflow-hidden rounded-md border border-rule"
    >
      {theme === 'dark' ? (
        <Page colors={DARK} />
      ) : theme === 'light' ? (
        <Page colors={LIGHT} />
      ) : (
        <>
          <Page colors={LIGHT} />
          {/* "System": the right half shows the dark page. */}
          <Page colors={DARK} style={{ clipPath: 'inset(0 0 0 50%)' }} />
        </>
      )}
    </span>
  );
}

export function PreferencesSection() {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? 'en') as Locale;
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const options: { id: ThemePreference; label: string }[] = [
    { id: 'system', label: t('settings.preferences.system') },
    { id: 'light', label: t('settings.preferences.light') },
    { id: 'dark', label: t('settings.preferences.dark') },
  ];

  return (
    <div>
      <h2 className="font-serif text-title font-normal">{t('settings.preferences.title')}</h2>
      <p className="mt-1 text-ink-muted">{t('settings.preferences.subtitle')}</p>

      <SettingGroup title={t('settings.preferences.appearance')}>
        <SettingRow
          id="theme-label"
          title={t('settings.preferences.theme')}
          description={t('settings.preferences.themeHint')}
        />
        <div role="radiogroup" aria-labelledby="theme-label" className="flex flex-wrap gap-3 pb-5">
          {options.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer flex-col items-start gap-2 rounded-md border border-transparent p-1.5 hover:bg-paper-sunken has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-lapis"
            >
              <input
                type="radio"
                name="theme"
                value={option.id}
                checked={theme === option.id}
                onChange={() => {
                  setTheme(option.id);
                }}
                className="sr-only"
              />
              <Preview theme={option.id} />
              <span className="px-0.5 text-ui">{option.label}</span>
            </label>
          ))}
        </div>
      </SettingGroup>

      <SettingGroup title={t('settings.preferences.languageGroup')}>
        <SettingRow
          id="language-label"
          title={t('settings.preferences.language')}
          description={t('settings.preferences.languageHint')}
        >
          {/* Each language is written in its own language, so anyone can find theirs. */}
          <div role="radiogroup" aria-labelledby="language-label" className="flex flex-wrap gap-2">
            {locales.map((locale) => (
              <label
                key={locale}
                lang={locale}
                className="cursor-pointer rounded-sm border border-rule-strong px-3 py-1.5 text-ui text-ink-muted hover:bg-paper-sunken hover:text-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-on-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-lapis"
              >
                <input
                  type="radio"
                  name="language"
                  value={locale}
                  checked={language === locale}
                  onChange={() => void i18n.changeLanguage(locale)}
                  className="sr-only"
                />
                {localeNames[locale]}
              </label>
            ))}
          </div>
        </SettingRow>
      </SettingGroup>
    </div>
  );
}
