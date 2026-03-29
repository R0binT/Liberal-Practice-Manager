import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Cabinet Liberal' }} />
      <Stack.Screen name="patients" options={{ title: 'Patients' }} />
    </Stack>
  );
}
