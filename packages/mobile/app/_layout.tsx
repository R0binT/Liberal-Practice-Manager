import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';

import { getAppTheme } from './theme';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.text,
        headerTitleStyle: { color: theme.colors.text },
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Cabinet Liberal' }} />
      <Stack.Screen name="patients" options={{ title: 'Patients' }} />
    </Stack>
  );
}
