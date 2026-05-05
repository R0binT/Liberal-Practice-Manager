import { DrawerToggleButton } from '@react-navigation/drawer';
import { Stack } from 'expo-router';
import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { buildDefaultStackScreenOptions } from '../../stack-screen-options';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function QuotesLayout(): ReactElement {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Stack screenOptions={buildDefaultStackScreenOptions(theme)}>
      <Stack.Screen
        name="index"
        options={{
          title: t('navigation.quotes'),
          headerLeft: (props) => <DrawerToggleButton {...props} />,
        }}
      />
      <Stack.Screen name="[id]" options={{ title: t('quotes.detailsTitle') }} />
    </Stack>
  );
}
