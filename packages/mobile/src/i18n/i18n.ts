import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import fr from './locales/fr.json';
import mobileExtraEn from './mobile-extra-en.json';
import mobileExtraFr from './mobile-extra-fr.json';
import mobileScreensEn from './mobile-screens-en.json';
import mobileScreensFr from './mobile-screens-fr.json';

type TranslationRecord = Readonly<Record<string, unknown>>;

const mergeTranslations = (
  base: TranslationRecord,
  extra: TranslationRecord,
  screens: TranslationRecord
): TranslationRecord => ({
  ...base,
  ...extra,
  common: {
    ...((base.common ?? {}) as TranslationRecord),
    ...((extra.common ?? {}) as TranslationRecord),
  },
  mobile: {
    ...((base.mobile ?? {}) as TranslationRecord),
    ...((extra.mobile ?? {}) as TranslationRecord),
    screens,
  },
});

void i18n.use(initReactI18next).init({
  react: {
    useSuspense: false,
  },
  resources: {
    fr: {
      translation: mergeTranslations(
        fr as TranslationRecord,
        mobileExtraFr as TranslationRecord,
        mobileScreensFr as TranslationRecord
      ),
    },
    en: {
      translation: mergeTranslations(
        en as TranslationRecord,
        mobileExtraEn as TranslationRecord,
        mobileScreensEn as TranslationRecord
      ),
    },
  },
  lng: 'fr',
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
});

export { i18n };
