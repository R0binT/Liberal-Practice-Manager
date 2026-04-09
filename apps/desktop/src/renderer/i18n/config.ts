import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import fr from './locales/fr.json';

const resources = {
  fr: { translation: fr },
  en: { translation: en },
};

// Keep French as app default locale
const supportedLanguages = ['fr', 'en'];

function getDefaultLanguage(): string {
  const osLang = navigator.language?.split('-')[0]?.toLowerCase();
  if (osLang === 'fr') {
    return 'fr';
  }
  return supportedLanguages.includes(osLang) ? osLang : 'fr';
}

// Get saved language from localStorage or fall back to OS language
const savedLanguage = localStorage.getItem('app-language') || getDefaultLanguage();

// Initialize i18n with optimized settings for faster startup
i18n.use(initReactI18next).init({
  resources,
  lng: savedLanguage,
  fallbackLng: 'fr',
  debug: false,
  // Performance optimizations
  load: 'languageOnly', // Only load language, not region (e.g., 'fr' not 'fr-FR')
  interpolation: {
    escapeValue: false, // React already escapes values
  },
  react: {
    useSuspense: false, // Disable suspense to avoid issues
  },
  // Disable unnecessary features for faster initialization
  initImmediate: false, // Wait for init() call
});

export default i18n;
