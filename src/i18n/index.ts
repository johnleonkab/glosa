import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import enCommon from './locales/en/common.json';
import enGlossary from './locales/en/glossary.json';
import esCommon from './locales/es/common.json';
import esGlossary from './locales/es/glossary.json';

export const defaultNS = 'common';

export const resources = {
  es: { common: esCommon, glossary: esGlossary },
  en: { common: enCommon, glossary: enGlossary },
} as const;

export type Locale = keyof typeof resources;
export const locales = Object.keys(resources) as Locale[];
export const localeNames: Record<Locale, string> = { es: 'Español', en: 'English' };

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    defaultNS,
    ns: ['common', 'glossary'],
    fallbackLng: 'en',
    supportedLngs: locales,
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false }, // React already escapes.
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'glosa.locale',
      caches: ['localStorage'],
    },
  });

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
