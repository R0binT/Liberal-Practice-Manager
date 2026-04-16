import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { View, Text, StyleSheet, Pressable, useColorScheme } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { getAppTheme } from './theme';

export default function HomeScreen(): ReactElement {
  const [gateReady, setGateReady] = useState<boolean>(false);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

  const runBiometricGate = useCallback(async (): Promise<void> => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      setGateReady(true);
      return;
    }
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!enrolled) {
      setGateReady(true);
      return;
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock',
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false,
    });
    if (result.success) {
      setGateReady(true);
    }
  }, []);

  useEffect(() => {
    void runBiometricGate();
  }, [runBiometricGate]);

  if (!gateReady) {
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
            },
          ]}
          onPress={() => void runBiometricGate()}
          accessibilityRole="button"
          accessibilityLabel="Try unlock again"
        >
          <Text style={[styles.menuText, { color: theme.colors.primaryText }]}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Text style={[styles.title, { color: theme.colors.text }]}>Gestionnaire Cabinet Liberal</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>Application mobile</Text>

      <View style={styles.menu}>
        <Link href="/patients" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.primary,
                borderRadius: theme.radius.md,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open patients"
          >
            <Text style={[styles.menuText, { color: theme.colors.primaryText }]}>Patients</Text>
          </Pressable>
        </Link>
        <Link href="/invoices" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open invoices"
          >
            <Text style={[styles.menuText, { color: theme.colors.text }]}>Factures</Text>
          </Pressable>
        </Link>
        <Link href="/quotes" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open quotes"
          >
            <Text style={[styles.menuText, { color: theme.colors.text }]}>Devis</Text>
          </Pressable>
        </Link>
        <Link href="/billing" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open billing sessions"
          >
            <Text style={[styles.menuText, { color: theme.colors.text }]}>Séances</Text>
          </Pressable>
        </Link>
        <Link href="/revenue" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open monthly revenue"
          >
            <Text style={[styles.menuText, { color: theme.colors.text }]}>Chiffre mensuel</Text>
          </Pressable>
        </Link>
        <Link href="/backup" asChild>
          <Pressable
            style={[
              styles.menuItem,
              {
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open backup import"
          >
            <Text style={[styles.menuText, { color: theme.colors.text }]}>Sauvegarde (import)</Text>
          </Pressable>
        </Link>
      </View>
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
  menu: {
    width: '100%',
    maxWidth: 300,
  },
  menuItem: {
    padding: 16,
    marginBottom: 12,
  },
  menuText: {
    fontSize: 18,
    textAlign: 'center',
  },
});
