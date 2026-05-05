import { DrawerToggleButton } from '@react-navigation/drawer';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAppTheme } from '@/hooks/use-app-theme';
import { buildDefaultStackScreenOptions } from '../../stack-screen-options';

export default function InvoiceHistoryLayout() {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Stack screenOptions={buildDefaultStackScreenOptions(theme)}>
      <Stack.Screen
        name="index"
        options={{
          title: t('navigation.invoiceHistory'),
          headerLeft: (props) => <DrawerToggleButton {...props} />,
        }}
      />
      <Stack.Screen
        name="[id]"
        options={{ title: t('mobile.screens.invoiceHistory.detailFallbackTitle') }}
      />
    </Stack>
  );
}
