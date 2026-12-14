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
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Invoice } from '@practice-manager/shared';

import { listInvoicesPage } from '@/application-client/invoices-gateway';
import ReadOnlyFeatureBanner from '@/components/read-only-feature-banner';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

export default function InvoiceHistoryScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, locale } = useFormatters();
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const theme = useAppTheme();

  const fetchInvoices = useCallback(async (): Promise<void> => {
    const page = await listInvoicesPage({
      patientNameQuery: debouncedSearch,
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 100,
    });
    setInvoices(page.invoices);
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
        await fetchInvoices();
        if (!cancelled && isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load invoice history:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadInvoices'));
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
  }, [fetchInvoices, t]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchInvoices();
    } catch (error) {
      console.error('Refresh invoice history failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.refreshFailed'));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchInvoices, t]);

  if (isLoading && invoices.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ReadOnlyFeatureBanner message={t('mobile.screens.invoiceHistory.readOnlyNotice')} />
      <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
        {t('mobile.screens.invoiceHistory.intro')}
      </Text>
      <TextInput
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('mobile.screens.invoiceHistory.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.invoiceHistory.searchA11y')}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={invoices}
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
              {t('mobile.screens.invoiceHistory.emptyTitle')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.invoiceHistory.emptyHint')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const rowId = item.id;
          const titleText =
            item.invoiceIdentifier ??
            t('mobile.screens.invoiceHistory.invoiceHash', { id: String(item.id ?? '?') });
          return (
            <Pressable
              onPress={() => {
                if (rowId == null) {
                  return;
                }
                router.push(`/invoice-history/${rowId}`);
              }}
              disabled={rowId == null}
              style={({ pressed }) => [getListCardStyle(theme, pressed), styles.itemRow]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.invoiceHistory.openA11y', { id: titleText })}
            >
              <View style={styles.itemTextCol}>
                <Text style={[styles.titleLine, { color: theme.colors.text }]}>{titleText}</Text>
                <Text style={[styles.patientLine, { color: theme.colors.textSecondary }]}>
                  {item.patientName || item.manualRecipient?.name || '—'}
                </Text>
                <Text style={[styles.amount, { color: theme.colors.text }]}>
                  {formatEuro(item.totalAmount)}
                </Text>
                <Text style={[styles.dateLine, { color: theme.colors.textSecondary }]}>
                  {item.createdAt
                    ? new Date(item.createdAt).toLocaleString(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                    : ''}
                </Text>
              </View>
              <Text style={[styles.rowChevron, { color: theme.colors.textTertiary }]}>›</Text>
            </Pressable>
          );
        }}
        contentContainerStyle={
          invoices.length === 0 ? styles.listEmptyContainer : styles.listContainer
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
