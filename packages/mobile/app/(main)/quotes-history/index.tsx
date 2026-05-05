import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Quote } from '@practice-manager/shared';

import { listQuotesPage } from '@/application-client/quotes-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

export default function QuotesHistoryScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, formatDateTime } = useFormatters();
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const theme = useAppTheme();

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
          console.error('Failed to load quotes history:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadQuoteHistory'));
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
  }, [fetchQuotes, t]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchQuotes();
    } catch (error) {
      console.error('Refresh quotes history failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.refreshFailed'));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchQuotes, t]);

  if (isLoading && quotes.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
        {t('mobile.screens.quoteHistory.intro')}
      </Text>
      <TextInput
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('mobile.screens.quoteHistory.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.quoteHistory.searchA11y')}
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
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              {t('mobile.screens.quoteHistory.emptyTitle')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.quoteHistory.emptyHint')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const rowId = item.id;
          const quoteTitle =
            item.quoteIdentifier ??
            t('mobile.screens.quoteHistory.quoteHash', { id: String(item.id ?? '?') });
          return (
            <Pressable
              onPress={() => {
                if (rowId == null) {
                  return;
                }
                router.push(`/quotes/${rowId}`);
              }}
              disabled={rowId == null}
              style={({ pressed }) => [getListCardStyle(theme, pressed), styles.itemRow]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.quoteHistory.openA11y', { id: quoteTitle })}
            >
              <View style={styles.itemTextCol}>
                <Text style={[styles.titleLine, { color: theme.colors.text }]}>{quoteTitle}</Text>
                <Text style={[styles.patientLine, { color: theme.colors.textSecondary }]}>
                  {item.patientName || item.manualRecipient?.name || '—'}
                </Text>
                <Text style={[styles.amount, { color: theme.colors.text }]}>
                  {formatEuro(item.totalAmount)}
                </Text>
                <Text style={[styles.dateLine, { color: theme.colors.textSecondary }]}>
                  {item.createdAt != null ? formatDateTime(item.createdAt) : ''}
                </Text>
              </View>
              <Text style={[styles.rowChevron, { color: theme.colors.textTertiary }]}>›</Text>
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
  hint: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowChevron: {
    fontSize: 22,
    fontWeight: '300',
    marginLeft: 8,
  },
  titleLine: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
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
