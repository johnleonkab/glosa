import { useTranslation } from 'react-i18next';
import { localeNames, locales, type Locale } from '../i18n';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const current = (i18n.resolvedLanguage ?? 'en') as Locale;
  return (
    <label className="inline-flex items-center gap-2 text-meta text-ink-faint">
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={current}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
        className="cursor-pointer rounded-sm bg-transparent py-1 font-mono text-meta uppercase text-ink-muted hover:text-ink"
      >
        {locales.map((l) => (
          <option key={l} value={l}>
            {localeNames[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
