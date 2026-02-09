import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import fr from './locales/fr.json';

const resources = {
  fr: { translation: fr },
  en: { translation: en },
};

// Get saved language from localStorage or default to English
const savedLanguage = localStorage.getItem('app-language') || 'en';

// Initialize i18n with optimized settings for faster startup
i18n.use(initReactI18next).init({
  resources,
  lng: savedLanguage,
  fallbackLng: 'en',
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
