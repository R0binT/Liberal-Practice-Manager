import { useNavigation } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Invoice } from '@practice-manager/shared';

import { getInvoiceById } from '@/application-client/invoices-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

export default function InvoiceDetailScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, formatDateTime } = useFormatters();
  const navigation = useNavigation();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const invoiceId = Number(idParam);
  const theme = useAppTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [isAbsent, setIsAbsent] = useState(false);

  const formatMinutes = (totalMinutes: number): string => {
    const minLabel = t('invoices.min');
    if (totalMinutes < 60) {
      return `${totalMinutes} ${minLabel}`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hours} h ${mins} ${minLabel}` : `${hours} h`;
  };

  const loadInvoice = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(invoiceId) || invoiceId <= 0) {
      setIsAbsent(true);
      setIsLoading(false);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.invalidInvoiceId'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
      return;
    }
    setIsLoading(true);
    setIsAbsent(false);
    try {
      const row = await getInvoiceById(invoiceId);
      if (row == null) {
        setIsAbsent(true);
        Alert.alert(t('mobile.screens.errors.notFound'), t('mobile.screens.errors.invoiceMissing'), [
          { text: t('common.ok'), onPress: () => router.back() },
        ]);
        return;
      }
      setInvoice(row);
    } catch (error) {
      console.error('Invoice load failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadInvoice'));
    } finally {
      setIsLoading(false);
    }
  }, [invoiceId, router, t]);

  useEffect(() => {
    void loadInvoice();
  }, [loadInvoice]);

  const headerTitle =
    invoice?.invoiceIdentifier ??
    (invoice?.id != null
      ? t('mobile.screens.invoiceHistory.invoiceHash', { id: String(invoice.id) })
      : t('mobile.screens.invoiceHistory.detailFallbackTitle'));

  useLayoutEffect(() => {
    navigation.setOptions({ title: headerTitle });
  }, [navigation, headerTitle]);

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!Number.isFinite(invoiceId) || invoiceId <= 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>{t('mobile.screens.errors.invalidId')}</Text>
      </View>
    );
  }

  if (!isLoading && isAbsent) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>
          {t('mobile.screens.errors.invoiceNotFoundShort')}
        </Text>
      </View>
    );
  }

  if (invoice == null) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>—</Text>
      </View>
    );
  }

  const recipientLabel =
    invoice.patientName || invoice.manualRecipient?.name || t('mobile.screens.patientDetail.notRecorded');

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={[getListCardStyle(theme, false), styles.summaryCard]}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('quotes.recipient')}</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{recipientLabel}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('invoices.totalAmount')}</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{formatEuro(invoice.totalAmount)}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('invoices.totalDuration')}</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {formatMinutes(invoice.totalDuration)}
        </Text>
        {invoice.periodStart != null || invoice.periodEnd != null ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('invoices.period')}</Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>
              {[invoice.periodStart, invoice.periodEnd].filter(Boolean).join(' → ')}
            </Text>
          </>
        ) : null}
        {invoice.paymentStatus != null ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('billing.paymentStatus')}</Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>
              {invoice.paymentStatus}
              {invoice.paymentMethod != null ? ` · ${invoice.paymentMethod}` : ''}
            </Text>
          </>
        ) : null}
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('invoices.creationDate')}</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {invoice.createdAt ? formatDateTime(invoice.createdAt) : '—'}
        </Text>
      </View>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{t('invoices.appointmentsList')}</Text>
      {invoice.sessions.length === 0 ? (
        <Text style={[styles.muted, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.invoiceDetail.noSessions')}
        </Text>
      ) : (
        invoice.sessions.map((session, index) => (
          <View
            key={session.id ?? index}
            style={[getListCardStyle(theme, false), styles.sessionRow]}
          >
            <Text style={[styles.sessionDate, { color: theme.colors.text }]}>{session.date}</Text>
            <Text style={[styles.sessionMeta, { color: theme.colors.textSecondary }]}>
              {formatEuro(session.price)}
              {session.duration != null
                ? ` · ${session.duration} ${t('invoices.min')}`
                : ''}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    marginBottom: 20,
  },
  label: {
    fontSize: 12,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  value: {
    fontSize: 16,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  muted: {
    fontSize: 14,
  },
  sessionRow: {
    marginBottom: 10,
  },
  sessionDate: {
    fontSize: 15,
    fontWeight: '600',
  },
  sessionMeta: {
    fontSize: 14,
    marginTop: 4,
  },
});
