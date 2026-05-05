import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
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
import type { BillingSession, Patient } from '@practice-manager/shared';

import { listBillingSessionsPage } from '@/application-client/billing-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

type BillingRow = BillingSession & { patient: Patient };

export default function BillingScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro, locale } = useFormatters();
  const navigation = useNavigation();
  const router = useRouter();
  const [sessions, setSessions] = useState<BillingRow[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const theme = useAppTheme();

  const fetchSessions = useCallback(async (): Promise<void> => {
    const page = await listBillingSessionsPage({
      patientNameQuery: debouncedSearch,
      dateFrom: '',
      dateTo: '',
      page: 0,
      pageSize: 100,
    });
    setSessions(page.sessions as BillingRow[]);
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
        await fetchSessions();
        if (!cancelled && isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load billing sessions:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadSessions'));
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
  }, [fetchSessions, t]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => router.push('/billing/create')}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.billingList.newSessionA11y')}
          style={[
            styles.headerFab,
            {
              backgroundColor: theme.colors.primarySurface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={[styles.headerFabText, { color: theme.colors.primary }]}>+</Text>
        </Pressable>
      ),
    });
  }, [navigation, router, t, theme.colors.border, theme.colors.primary, theme.colors.primarySurface]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchSessions();
    } catch (error) {
      console.error('Refresh billing failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.refreshFailed'));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchSessions, t]);

  if (isLoading && sessions.length === 0) {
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
        placeholder={t('mobile.screens.billingList.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.billingList.searchA11y')}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={sessions}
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
              {t('mobile.screens.billingList.emptyTitle')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.billingList.emptyHint')}
            </Text>
          </View>
        }
        ListHeaderComponent={
          <Pressable
            onPress={() => router.push('/billing/create')}
            style={({ pressed }) => [
              styles.createBanner,
              {
                backgroundColor: pressed ? theme.colors.primaryDark : theme.colors.primary,
                borderRadius: theme.radius.lg,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.billingList.newSessionA11y')}
          >
            <Text style={[styles.createBannerText, { color: theme.colors.primaryText }]}>
              {t('mobile.screens.billingList.newSession')}
            </Text>
          </Pressable>
        }
        renderItem={({ item }) => {
          const patientLabel = `${item.patient.firstName} ${item.patient.lastName}`.trim();
          const rowId = item.id;
          return (
            <Pressable
              onPress={() => {
                if (rowId == null) {
                  return;
                }
                router.push(`/billing/${rowId}`);
              }}
              disabled={rowId == null}
              style={({ pressed }) => [getListCardStyle(theme, pressed), styles.itemRow]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.billingList.openSessionA11y', {
                patient: patientLabel,
                amount: formatEuro(item.price),
              })}
            >
              <View style={styles.itemTextCol}>
                <Text style={[styles.titleLine, { color: theme.colors.text }]}>{patientLabel}</Text>
                <Text style={[styles.patientLine, { color: theme.colors.textSecondary }]}>
                  {item.date
                    ? new Date(item.date).toLocaleString(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                    : '—'}
                  {' · '}
                  {Math.floor(item.duration)} {t('billing.min')}
                </Text>
                <Text style={[styles.amount, { color: theme.colors.text }]}>{formatEuro(item.price)}</Text>
              </View>
              <Text style={[styles.rowChevron, { color: theme.colors.textTertiary }]}>›</Text>
            </Pressable>
          );
        }}
        contentContainerStyle={
          sessions.length === 0 ? styles.listEmptyContainer : styles.listContainer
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
  headerFab: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  headerFabText: {
    fontSize: 24,
    fontWeight: '400',
    lineHeight: 28,
    marginTop: -1,
  },
  createBanner: {
    paddingVertical: 14,
    marginBottom: 12,
    alignItems: 'center',
  },
  createBannerText: {
    fontSize: 16,
    fontWeight: '600',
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
