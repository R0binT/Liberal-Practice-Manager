import * as LocalAuthentication from 'expo-local-authentication';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useSessionGate } from '@/contexts/session-gate-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  loadOptionalAppPassphrase,
  verifyOptionalAppPassphrase,
} from '@/lib/optional-app-passphrase-storage';

export default function HomeScreen(): ReactElement {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { isAppUnlocked, unlockApp } = useSessionGate();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [biometricPassed, setBiometricPassed] = useState(false);
  const [requiresPassphrase, setRequiresPassphrase] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [passphraseError, setPassphraseError] = useState<string | null>(null);

  const runBiometricGate = useCallback(async (): Promise<void> => {
    setIsAuthenticating(true);
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        setBiometricPassed(true);
        return;
      }
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!enrolled) {
        setBiometricPassed(true);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: t('mobile.unlock.biometricPrompt'),
        cancelLabel: t('common.cancel'),
        fallbackLabel: t('mobile.unlock.devicePasscode'),
        disableDeviceFallback: false,
      });
      if (result.success) {
        setBiometricPassed(true);
      }
    } finally {
      setIsAuthenticating(false);
    }
  }, [t]);

  useEffect(() => {
    if (!isAppUnlocked) {
      void runBiometricGate();
    }
  }, [isAppUnlocked, runBiometricGate]);

  useEffect(() => {
    if (!biometricPassed || isAppUnlocked) {
      return;
    }
    void (async (): Promise<void> => {
      const stored = await loadOptionalAppPassphrase();
      if (stored == null) {
        unlockApp();
        return;
      }
      setRequiresPassphrase(true);
    })();
  }, [biometricPassed, isAppUnlocked, unlockApp]);

  const handlePassphraseSubmit = useCallback(async (): Promise<void> => {
    setPassphraseError(null);
    const ok = await verifyOptionalAppPassphrase(passphraseInput);
    if (!ok) {
      setPassphraseError(t('mobile.unlock.passphraseMismatch'));
      return;
    }
    setPassphraseInput('');
    unlockApp();
  }, [passphraseInput, t, unlockApp]);

  if (isAppUnlocked) {
    return <Redirect href="/patients" />;
  }

  if (requiresPassphrase && biometricPassed) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        <Text style={[styles.title, { color: theme.colors.text }]}>{t('mobile.unlock.passphraseTitle')}</Text>
        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
          {t('mobile.unlock.passphraseSubtitle')}
        </Text>
        <TextInput
          value={passphraseInput}
          onChangeText={setPassphraseInput}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('mobile.unlock.passphrasePlaceholder')}
          placeholderTextColor={theme.colors.textTertiary}
          style={[
            styles.input,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.borderSubtle,
              color: theme.colors.text,
            },
          ]}
          accessibilityLabel={t('mobile.unlock.passphraseA11y')}
        />
        {passphraseError != null ? (
          <Text style={[styles.errorText, { color: theme.colors.danger }]}>{passphraseError}</Text>
        ) : null}
        <Pressable
          style={[
            styles.menuItem,
            {
              backgroundColor: theme.colors.primary,
              borderRadius: theme.radius.md,
            },
          ]}
          onPress={() => void handlePassphraseSubmit()}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.unlock.passphraseSubmitA11y')}
        >
          <Text style={[styles.menuText, { color: theme.colors.primaryText }]}>
            {t('mobile.unlock.passphraseSubmit')}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Text style={[styles.title, { color: theme.colors.text }]}>
        {t('mobile.unlock.appTitle')}
      </Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
        {t('mobile.unlock.biometricSubtitle')}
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
        accessibilityLabel={t('mobile.unlock.retryA11y')}
      >
        <Text style={[styles.menuText, { color: theme.colors.primaryText }]}>
          {isAuthenticating ? '…' : t('mobile.unlock.retry')}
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
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 24,
    textAlign: 'center',
  },
  input: {
    width: '100%',
    maxWidth: 320,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 14,
    marginBottom: 12,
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