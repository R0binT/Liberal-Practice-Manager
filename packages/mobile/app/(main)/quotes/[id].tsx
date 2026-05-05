import { useNavigation } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Quote } from '@practice-manager/shared';

import { getQuoteById } from '@/application-client/quotes-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

export default function QuoteDetailScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, formatDateTime } = useFormatters();
  const navigation = useNavigation();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const quoteId = Number(idParam);
  const theme = useAppTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [isAbsent, setIsAbsent] = useState(false);

  const formatTotalDuration = useMemo(
    () =>
      (totalMinutes: number): string => {
        if (totalMinutes < 60) {
          return t('mobile.screens.quotes.durationMinutesShort', { count: totalMinutes });
        }
        const hours = Math.floor(totalMinutes / 60);
        const mins = totalMinutes % 60;
        if (mins > 0) {
          return t('mobile.screens.quotes.durationHoursMinutes', { hours, mins });
        }
        return t('mobile.screens.quotes.durationHoursOnly', { hours });
      },
    [t]
  );

  const loadQuote = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(quoteId) || quoteId <= 0) {
      setIsAbsent(true);
      setIsLoading(false);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.invalidQuoteId'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
      return;
    }
    setIsLoading(true);
    setIsAbsent(false);
    try {
      const row = await getQuoteById(quoteId);
      if (row == null) {
        setIsAbsent(true);
        Alert.alert(t('mobile.screens.errors.notFound'), t('mobile.screens.errors.quoteMissing'), [
          { text: t('common.ok'), onPress: () => router.back() },
        ]);
        return;
      }
      setQuote(row);
    } catch (error) {
      console.error('Quote load failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadQuote'));
    } finally {
      setIsLoading(false);
    }
  }, [quoteId, router, t]);

  useEffect(() => {
    void loadQuote();
  }, [loadQuote]);

  const headerTitle = useMemo(() => {
    if (quote?.quoteIdentifier != null) {
      return quote.quoteIdentifier;
    }
    if (quote?.id != null) {
      return t('mobile.screens.quotes.quoteHash', { id: String(quote.id) });
    }
    return t('mobile.screens.quotes.detailFallbackTitle');
  }, [quote?.id, quote?.quoteIdentifier, t]);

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

  if (!Number.isFinite(quoteId) || quoteId <= 0) {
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
          {t('mobile.screens.errors.quoteNotFoundShort')}
        </Text>
      </View>
    );
  }

  if (quote == null) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>—</Text>
      </View>
    );
  }

  const recipientLabel =
    quote.patientName || quote.manualRecipient?.name || t('mobile.screens.patientDetail.notRecorded');

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={[getListCardStyle(theme, false), styles.summaryCard]}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('quotes.recipient')}
        </Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{recipientLabel}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('billing.totalAmount')}
        </Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{formatEuro(quote.totalAmount)}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('billing.totalDuration')}
        </Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {formatTotalDuration(quote.totalDuration)}
        </Text>
        {quote.quoteValidityDays != null ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.quotes.validityDaysLabel')}
            </Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>{quote.quoteValidityDays}</Text>
          </>
        ) : null}
        {quote.paymentConditions != null && quote.paymentConditions.length > 0 ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              {t('quotes.paymentConditions')}
            </Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>{quote.paymentConditions}</Text>
          </>
        ) : null}
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.quotes.createdLabel')}
        </Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {quote.createdAt != null ? formatDateTime(quote.createdAt) : '—'}
        </Text>
      </View>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{t('quotes.sessions')}</Text>
      {quote.sessions.length === 0 ? (
        <Text style={[styles.muted, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.quotes.noSessions')}
        </Text>
      ) : (
        quote.sessions.map((session, index) => (
          <View
            key={session.id ?? index}
            style={[getListCardStyle(theme, false), styles.sessionRow]}
          >
            <Text style={[styles.sessionDate, { color: theme.colors.text }]}>{session.date}</Text>
            <Text style={[styles.sessionMeta, { color: theme.colors.textSecondary }]}>
              {formatEuro(session.price)}
              {session.duration != null ? ` · ${session.duration} ${t('billing.min')}` : ''}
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
