import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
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
import type { BillingSession, Patient } from '@practice-manager/shared';

import { listBillingSessionsPage } from '@/application-client/billing-gateway';
import { getAppTheme } from '../theme';

const SEARCH_DEBOUNCE_MS = 350;

type BillingRow = BillingSession & { patient: Patient };

const formatEuro = (amount: number): string =>
  `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export default function BillingScreen(): ReactElement {
  const navigation = useNavigation();
  const router = useRouter();
  const [sessions, setSessions] = useState<BillingRow[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isFirstLoadRef = useRef(true);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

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
          Alert.alert('Erreur', 'Impossible de charger les séances.');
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
  }, [fetchSessions]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => router.push('/billing/create')}
          accessibilityRole="button"
          accessibilityLabel="Nouvelle séance"
          style={styles.headerButton}
        >
          <Text style={[styles.headerButtonText, { color: theme.colors.primary }]}>+</Text>
        </Pressable>
      ),
    });
  }, [navigation, router, theme.colors.primary]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchSessions();
    } catch (error) {
      console.error('Refresh billing failed:', error);
      Alert.alert('Erreur', 'Actualisation impossible.');
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchSessions]);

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
        placeholder="Rechercher par patient"
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.search,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
          },
        ]}
        accessibilityLabel="Recherche séances"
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
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aucune séance</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              Importez une sauvegarde ou créez une séance avec le bouton + ou « Nouvelle séance ».
            </Text>
          </View>
        }
        ListHeaderComponent={
          <Pressable
            onPress={() => router.push('/billing/create')}
            style={[
              styles.createBanner,
              {
                backgroundColor: theme.colors.primary,
                borderRadius: theme.radius.md,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Nouvelle séance"
          >
            <Text style={[styles.createBannerText, { color: theme.colors.primaryText }]}>
              Nouvelle séance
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
              accessibilityLabel={`Ouvrir la séance ${patientLabel}, ${formatEuro(item.price)}`}
            >
              <Text style={[styles.titleLine, { color: theme.colors.text }]}>{patientLabel}</Text>
              <Text style={[styles.patientLine, { color: theme.colors.textSecondary }]}>
                {item.date ? new Date(item.date).toLocaleString('fr-FR') : '—'} ·{' '}
                {Math.floor(item.duration)} min
              </Text>
              <Text style={[styles.amount, { color: theme.colors.text }]}>{formatEuro(item.price)}</Text>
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
  search: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    fontSize: 16,
  },
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 4,
  },
  headerButtonText: {
    fontSize: 28,
    fontWeight: '300',
    lineHeight: 32,
  },
  createBanner: {
    paddingVertical: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  createBannerText: {
    fontSize: 16,
    fontWeight: '600',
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
