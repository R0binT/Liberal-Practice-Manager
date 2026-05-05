import { useEffect, type ReactElement } from 'react';

import { usePreferences } from '@/contexts/preferences-context';
import { i18n } from '@/i18n/i18n';

/**
 * Keeps i18next in sync with persisted language preference after hydration.
 */
export const I18nLanguageSync = (): ReactElement | null => {
  const { language } = usePreferences();
  useEffect(() => {
    void i18n.changeLanguage(language);
  }, [language]);
  return null;
};
