import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { MonthlyRevenueMonthTotals } from '@practice-manager/shared';

import { listMonthlyRevenuePage } from '@/application-client/billing-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

const formatMonthKey = (monthKey: string, localeTag: string): string => {
  const [y, m] = monthKey.split('-');
  if (!y || !m) {
    return monthKey;
  }
  const date = new Date(Number(y), Number(m) - 1, 1);
  try {
    return new Intl.DateTimeFormat(localeTag, { month: 'short', year: 'numeric' }).format(date);
  } catch {
    return `${m}/${y}`;
  }
};

export default function RevenueScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, locale } = useFormatters();
  const [monthTotals, setMonthTotals] = useState<MonthlyRevenueMonthTotals[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const theme = useAppTheme();

  const fetchRevenue = useCallback(async (): Promise<void> => {
    const page = await listMonthlyRevenuePage({
      patientNameQuery: debouncedSearch,
      monthFilterKey: '',
      page: 0,
      pageSize: 100,
    });
    setMonthTotals(page.monthTotals);
  }, [debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      try {
        await fetchRevenue();
        if (!cancelled && isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load monthly revenue:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadRevenue'));
          if (isFirstLoadRef.current) {
            isFirstLoadRef.current = false;
            setIsLoading(false);
          }
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [fetchRevenue, t]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchRevenue();
    } catch (error) {
      console.error('Refresh revenue failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.refreshFailed'));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchRevenue, t]);

  const formatMonth = useMemo(() => (key: string) => formatMonthKey(key, locale), [locale]);

  if (isLoading && monthTotals.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <TextInput
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('mobile.screens.monthlyRevenue.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.monthlyRevenue.searchA11y')}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={monthTotals}
        keyExtractor={(item) => item.monthKey}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyWrap,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              {t('mobile.screens.monthlyRevenue.emptyTitle')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {debouncedSearch.length > 0
                ? t('mobile.screens.monthlyRevenue.emptyFilterHint')
                : t('mobile.screens.monthlyRevenue.emptyHint')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const monthLabel = formatMonth(item.monthKey);
          return (
            <View
              style={[getListCardStyle(theme, false), styles.revenueCard]}
              accessibilityRole="text"
              accessibilityLabel={t('mobile.screens.monthlyRevenue.rowA11y', {
                month: monthLabel,
                amount: formatEuro(item.total),
              })}
            >
              <Text style={[styles.titleLine, { color: theme.colors.text }]}>{monthLabel}</Text>
              <Text style={[styles.line, { color: theme.colors.textSecondary }]}>
                {t('mobile.screens.monthlyRevenue.appointmentsCount', {
                  count: item.totalAppointments,
                })}
              </Text>
              <Text style={[styles.amount, { color: theme.colors.text }]}>{formatEuro(item.total)}</Text>
              {typeof item.totalPastAmount === 'number' ? (
                <Text style={[styles.line, { color: theme.colors.textSecondary }]}>
                  {t('mobile.screens.monthlyRevenue.pastAmountLine', {
                    amount: formatEuro(item.totalPastAmount),
                  })}
                </Text>
              ) : null}
            </View>
          );
        }}
        contentContainerStyle={
          monthTotals.length === 0 ? styles.listEmptyContainer : styles.listContainer
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revenueCard: {
    marginBottom: 10,
  },
  titleLine: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  line: {
    fontSize: 14,
    marginTop: 4,
  },
  amount: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  listContainer: {
    paddingBottom: 16,
  },
  listEmptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 16,
  },
  emptyWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    borderRadius: 16,
  },
  emptyTitle: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptySubtitle: {
    textAlign: 'center',
    fontSize: 14,
  },
});
