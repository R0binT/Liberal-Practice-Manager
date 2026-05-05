import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BillingSession, Patient } from '@practice-manager/shared';

import { getBillingSessionById } from '@/application-client/billing-gateway';
import { useAppTheme } from '@/hooks/use-app-theme';

import { BillingSessionEditor } from './session-editor';

export default function EditBillingSessionScreen(): ReactElement {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useAppTheme();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<(BillingSession & { patient: Patient }) | null>(null);

  const rawId = Array.isArray(id) ? id[0] : id;
  const sessionId = typeof rawId === 'string' ? Number.parseInt(rawId, 10) : Number.NaN;

  useEffect(() => {
    if (!Number.isFinite(sessionId) || sessionId <= 0) {
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.invalidId'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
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
          Alert.alert(t('mobile.screens.errors.notFound'), t('mobile.screens.errors.sessionMissing'), [
            { text: t('common.ok'), onPress: () => router.back() },
          ]);
        } else {
          setSession(row);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Load billing session failed:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadSession'), [
            { text: t('common.ok'), onPress: () => router.back() },
          ]);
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
  }, [sessionId, router, t]);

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
