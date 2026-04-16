import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, View, useColorScheme } from 'react-native';
import type { BillingSession, Patient } from '@practice-manager/shared';

import { getBillingSessionById } from '@/application-client/billing-gateway';
import { getAppTheme } from '../theme';

import { BillingSessionEditor } from './session-editor';

export default function EditBillingSessionScreen(): ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<(BillingSession & { patient: Patient }) | null>(null);

  const rawId = Array.isArray(id) ? id[0] : id;
  const sessionId = typeof rawId === 'string' ? Number.parseInt(rawId, 10) : Number.NaN;

  useEffect(() => {
    if (!Number.isFinite(sessionId) || sessionId <= 0) {
      Alert.alert('Erreur', 'Identifiant invalide.', [{ text: 'OK', onPress: () => router.back() }]);
      setReady(true);
      return;
    }
    let cancelled = false;
    const run = async (): Promise<void> => {
      try {
        const row = await getBillingSessionById(sessionId);
        if (cancelled) {
          return;
        }
        if (!row) {
          Alert.alert('Introuvable', 'Cette séance n’existe pas.', [{ text: 'OK', onPress: () => router.back() }]);
        } else {
          setSession(row);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Load billing session failed:', error);
          Alert.alert('Erreur', 'Chargement impossible.', [{ text: 'OK', onPress: () => router.back() }]);
        }
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [sessionId, router]);

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (session == null) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
        }}
      />
    );
  }

  return <BillingSessionEditor mode="edit" sessionId={sessionId} initialSession={session} />;
}
