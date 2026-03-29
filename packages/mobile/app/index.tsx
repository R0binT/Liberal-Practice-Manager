import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function HomeScreen(): ReactElement {
  const [gateReady, setGateReady] = useState<boolean>(false);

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
      <View style={styles.container}>
        <StatusBar style="auto" />
        <Text style={styles.title}>Gestionnaire Cabinet Liberal</Text>
        <Text style={styles.subtitle}>Confirm with Face ID, fingerprint, or device passcode</Text>
        <Pressable
          style={styles.menuItem}
          onPress={() => void runBiometricGate()}
          accessibilityRole="button"
          accessibilityLabel="Try unlock again"
        >
          <Text style={styles.menuText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      <Text style={styles.title}>Gestionnaire Cabinet Liberal</Text>
      <Text style={styles.subtitle}>Application mobile</Text>

      <View style={styles.menu}>
        <Link href="/patients" asChild>
          <Pressable style={styles.menuItem}>
            <Text style={styles.menuText}>Patients</Text>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#333',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 40,
    textAlign: 'center',
  },
  menu: {
    width: '100%',
    maxWidth: 300,
  },
  menuItem: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  menuText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
  },
});
