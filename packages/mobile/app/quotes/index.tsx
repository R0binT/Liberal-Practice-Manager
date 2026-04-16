import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import type { Quote } from '@practice-manager/shared';

import { listQuotesPage } from '@/application-client/quotes-gateway';
import { getAppTheme } from '../theme';

const SEARCH_DEBOUNCE_MS = 350;

const formatEuro = (amount: number): string =>
  `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export default function QuotesScreen(): ReactElement {
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

  const fetchQuotes = useCallback(async (): Promise<void> => {
    const page = await listQuotesPage({
      patientNameQuery: debouncedSearch,
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 100,
    });
    setQuotes(page.quotes);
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
        await fetchQuotes();
        if (!cancelled && isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load quotes:', error);
          Alert.alert('Erreur', 'Impossible de charger les devis.');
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
  }, [fetchQuotes]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchQuotes();
    } catch (error) {
      console.error('Refresh quotes failed:', error);
      Alert.alert('Erreur', 'Actualisation impossible.');
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchQuotes]);

  if (isLoading && quotes.length === 0) {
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
        placeholder="Rechercher (patient, destinataire…)"
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.search,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
          },
        ]}
        accessibilityLabel="Recherche devis"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={quotes}
        keyExtractor={(item) => (item.id ?? 0).toString()}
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
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aucun devis</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              Les devis créés sur cet appareil ou importés apparaîtront ici.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const rowId = item.id;
          return (
            <Pressable
              onPress={() => {
                if (rowId == null) {
                  return;
                }
                router.push(`/quotes/${rowId}`);
              }}
              disabled={rowId == null}
              style={[
                styles.item,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.md,
                  ...theme.shadow.card,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir ${item.quoteIdentifier ?? 'devis'}`}
            >
              <Text style={[styles.titleLine, { color: theme.colors.text }]}>
                {item.quoteIdentifier ?? `Devis #${item.id ?? '?'}`}
              </Text>
              <Text style={[styles.patientLine, { color: theme.colors.textSecondary }]}>
                {item.patientName || item.manualRecipient?.name || '—'}
              </Text>
              <Text style={[styles.amount, { color: theme.colors.text }]}>
                {formatEuro(item.totalAmount)}
              </Text>
              <Text style={[styles.dateLine, { color: theme.colors.textSecondary }]}>
                {item.createdAt ? new Date(item.createdAt).toLocaleString('fr-FR') : ''}
              </Text>
            </Pressable>
          );
        }}
        contentContainerStyle={
          quotes.length === 0 ? styles.listEmptyContainer : styles.listContainer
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
  patientLine: {
    fontSize: 14,
    marginTop: 4,
  },
  amount: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  dateLine: {
    fontSize: 13,
    marginTop: 4,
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
