import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

const STORAGE_THEME = 'mobile-app-color-scheme';
const STORAGE_LANGUAGE = 'mobile-app-language';

export type ColorSchemePreference = 'system' | 'light' | 'dark';
export type AppLanguageCode = 'fr' | 'en';

type PreferencesContextValue = Readonly<{
  colorSchemePreference: ColorSchemePreference;
  setColorSchemePreference: (value: ColorSchemePreference) => void;
  language: AppLanguageCode;
  setLanguage: (value: AppLanguageCode) => void;
  resolvedScheme: 'light' | 'dark';
  isHydrated: boolean;
}>;

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider = (props: { readonly children: ReactNode }): ReactElement => {
  const systemScheme = useColorScheme();
  const [colorSchemePreference, setColorSchemePreferenceState] =
    useState<ColorSchemePreference>('system');
  const [language, setLanguageState] = useState<AppLanguageCode>('fr');
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const [rawTheme, rawLang] = await Promise.all([
          AsyncStorage.getItem(STORAGE_THEME),
          AsyncStorage.getItem(STORAGE_LANGUAGE),
        ]);
        if (cancelled) {
          return;
        }
        if (rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'system') {
          setColorSchemePreferenceState(rawTheme);
        }
        if (rawLang === 'en' || rawLang === 'fr') {
          setLanguageState(rawLang);
        }
      } catch (error) {
        console.error('Preferences load failed:', error);
      } finally {
        if (!cancelled) {
          setIsHydrated(true);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const setColorSchemePreference = useCallback((value: ColorSchemePreference): void => {
    setColorSchemePreferenceState(value);
    void AsyncStorage.setItem(STORAGE_THEME, value);
  }, []);

  const setLanguage = useCallback((value: AppLanguageCode): void => {
    setLanguageState(value);
    void AsyncStorage.setItem(STORAGE_LANGUAGE, value);
  }, []);

  const resolvedScheme: 'light' | 'dark' = useMemo(() => {
    if (colorSchemePreference === 'light') {
      return 'light';
    }
    if (colorSchemePreference === 'dark') {
      return 'dark';
    }
    return systemScheme === 'dark' ? 'dark' : 'light';
  }, [colorSchemePreference, systemScheme]);

  const value = useMemo(
    (): PreferencesContextValue => ({
      colorSchemePreference,
      setColorSchemePreference,
      language,
      setLanguage,
      resolvedScheme,
      isHydrated,
    }),
    [
      colorSchemePreference,
      setColorSchemePreference,
      language,
      setLanguage,
      resolvedScheme,
      isHydrated,
    ]
  );

  return <PreferencesContext.Provider value={value}>{props.children}</PreferencesContext.Provider>;
};

export const usePreferences = (): PreferencesContextValue => {
  const ctx = useContext(PreferencesContext);
  if (ctx == null) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
};
