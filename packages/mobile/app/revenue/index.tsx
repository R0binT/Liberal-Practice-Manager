import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import type { MonthlyRevenueMonthTotals } from '@practice-manager/shared';

import { listMonthlyRevenuePage } from '@/application-client/billing-gateway';
import { getAppTheme } from '../theme';

const SEARCH_DEBOUNCE_MS = 350;

const formatEuro = (amount: number): string =>
  `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const formatMonthLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split('-');
  if (!y || !m) {
    return monthKey;
  }
  return `${m}/${y}`;
};

export default function RevenueScreen(): ReactElement {
  const [monthTotals, setMonthTotals] = useState<MonthlyRevenueMonthTotals[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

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
          Alert.alert('Erreur', 'Impossible de charger le chiffre d’affaires.');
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
  }, [fetchRevenue]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchRevenue();
    } catch (error) {
      console.error('Refresh revenue failed:', error);
      Alert.alert('Erreur', 'Actualisation impossible.');
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchRevenue]);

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
        placeholder="Filtrer par nom de patient"
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.search,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
          },
        ]}
        accessibilityLabel="Filtrer CA par patient"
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
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aucune donnée</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              Aucune séance non annulée ne correspond à ce filtre.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.item,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.md,
                ...theme.shadow.card,
              },
            ]}
            accessibilityRole="text"
            accessibilityLabel={`Mois ${formatMonthLabel(item.monthKey)}, total ${formatEuro(item.total)}`}
          >
            <Text style={[styles.titleLine, { color: theme.colors.text }]}>
              {formatMonthLabel(item.monthKey)}
            </Text>
            <Text style={[styles.line, { color: theme.colors.textSecondary }]}>
              {item.totalAppointments} séance(s)
            </Text>
            <Text style={[styles.amount, { color: theme.colors.text }]}>{formatEuro(item.total)}</Text>
            {typeof item.totalPastAmount === 'number' ? (
              <Text style={[styles.line, { color: theme.colors.textSecondary }]}>
                Dont passé (mois le plus récent) : {formatEuro(item.totalPastAmount)}
              </Text>
            ) : null}
          </View>
        )}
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
  search: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    fontSize: 16,
  },
  item: {
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  titleLine: {
    fontSize: 16,
    fontWeight: '600',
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
    borderWidth: 1,
    padding: 16,
    borderRadius: 14,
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
