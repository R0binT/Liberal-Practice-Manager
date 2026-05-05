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
import type { BillingSession, Patient } from '@practice-manager/shared';

import { listBillingSessionsPage } from '@/application-client/billing-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

type BillingRow = BillingSession & { patient: Patient };

const compareSessionDateDesc = (a: BillingRow, b: BillingRow): number =>
  (b.date ?? '').localeCompare(a.date ?? '', undefined, { sensitivity: 'base' });

export default function AppointmentsScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatEuro } = useFormatters();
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
      pageSize: 200,
    });
    const rows = [...(page.sessions as BillingRow[])].sort(compareSessionDateDesc);
    setSessions(rows);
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
          console.error('Failed to load appointments:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadAppointments'));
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

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchSessions();
    } catch (error) {
      console.error('Refresh appointments failed:', error);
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
      <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
        {t('mobile.screens.appointments.intro')}
      </Text>
      <TextInput
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('mobile.screens.appointments.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.appointments.searchA11y')}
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
              {t('mobile.screens.appointments.emptyTitle')}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.appointments.emptyHint')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const rowId = item.id;
          const patientLabel =
            item.patient != null
              ? `${item.patient.firstName} ${item.patient.lastName}`
              : t('mobile.screens.appointments.patientNumber', { id: String(item.patientId) });
          const cancelledSuffix = item.cancelled
            ? ` · ${t('mobile.screens.appointments.cancelledSuffix')}`
            : '';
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
              accessibilityLabel={t('mobile.screens.appointments.openA11yWithPatient', {
                patient: patientLabel,
                amount: formatEuro(item.price),
              })}
            >
              <View style={styles.itemTextCol}>
                <Text style={[styles.dateLine, { color: theme.colors.primary }]}>{item.date}</Text>
                <Text style={[styles.titleLine, { color: theme.colors.text }]}>{patientLabel}</Text>
                <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>
                  {item.duration} {t('billing.min')} · {formatEuro(item.price)}
                  {cancelledSuffix}
                </Text>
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
  dateLine: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  titleLine: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  meta: {
    fontSize: 14,
    marginTop: 6,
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
