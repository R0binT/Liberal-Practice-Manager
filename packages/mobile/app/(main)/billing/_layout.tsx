import { DrawerToggleButton } from '@react-navigation/drawer';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAppTheme } from '@/hooks/use-app-theme';
import { buildDefaultStackScreenOptions } from '../../stack-screen-options';

export default function BillingLayout() {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Stack screenOptions={buildDefaultStackScreenOptions(theme)}>
      <Stack.Screen
        name="index"
        options={{
          title: t('mobile.screens.billingList.titleStack'),
          headerLeft: (props) => <DrawerToggleButton {...props} />,
        }}
      />
      <Stack.Screen
        name="create"
        options={{ title: t('mobile.screens.billingEditor.createTitle') }}
      />
      <Stack.Screen
        name="[id]"
        options={{ title: t('mobile.screens.billingEditor.editTitle') }}
      />
    </Stack>
  );
}
