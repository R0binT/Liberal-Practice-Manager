import { Stack } from 'expo-router';
import { I18nextProvider } from 'react-i18next';
import { useColorScheme } from 'react-native';

import { CommercialAccessProvider } from '@/contexts/commercial-access-context';
import { PreferencesProvider } from '@/contexts/preferences-context';
import { SessionGateProvider } from '@/contexts/session-gate-context';
import { I18nLanguageSync } from '@/i18n/i18n-language-sync';
import { i18n } from '@/i18n/i18n';

import { getAppTheme } from './theme';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

  return (
    <PreferencesProvider>
      <SessionGateProvider>
        <CommercialAccessProvider>
          <I18nextProvider i18n={i18n}>
            <I18nLanguageSync />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: theme.colors.surface },
                headerTintColor: theme.colors.text,
                headerTitleStyle: { color: theme.colors.text },
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            >
              <Stack.Screen name="index" options={{ title: 'Cabinet Liberal', headerShown: false }} />
              <Stack.Screen name="(main)" options={{ headerShown: false }} />
            </Stack>
          </I18nextProvider>
        </CommercialAccessProvider>
      </SessionGateProvider>
    </PreferencesProvider>
  );
}
