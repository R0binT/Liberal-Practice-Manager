import * as LocalAuthentication from 'expo-local-authentication';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSessionGate } from '@/contexts/session-gate-context';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function HomeScreen(): ReactElement {
  const theme = useAppTheme();
  const { isAppUnlocked, unlockApp } = useSessionGate();
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const runBiometricGate = useCallback(async (): Promise<void> => {
    setIsAuthenticating(true);
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        unlockApp();
        return;
      }
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!enrolled) {
        unlockApp();
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use passcode',
        disableDeviceFallback: false,
      });
      if (result.success) {
        unlockApp();
      }
    } finally {
      setIsAuthenticating(false);
    }
  }, [unlockApp]);

  useEffect(() => {
    if (!isAppUnlocked) {
      void runBiometricGate();
    }
  }, [isAppUnlocked, runBiometricGate]);

  if (isAppUnlocked) {
    return <Redirect href="/patients" />;
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Text style={[styles.title, { color: theme.colors.text }]}>Gestionnaire Cabinet Liberal</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
        Confirm with Face ID, fingerprint, or device passcode
      </Text>
      <Pressable
        style={[
          styles.menuItem,
          {
            backgroundColor: theme.colors.primary,
            borderRadius: theme.radius.md,
            opacity: isAuthenticating ? 0.7 : 1,
          },
        ]}
        onPress={() => void runBiometricGate()}
        disabled={isAuthenticating}
        accessibilityRole="button"
        accessibilityLabel="Try unlock again"
      >
        <Text style={[styles.menuText, { color: theme.colors.primaryText }]}>
          {isAuthenticating ? '…' : 'Try again'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 40,
    textAlign: 'center',
  },
  menuItem: {
    padding: 16,
    minWidth: 200,
  },
  menuText: {
    fontSize: 18,
    textAlign: 'center',
  },
});
