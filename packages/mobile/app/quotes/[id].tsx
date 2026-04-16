import { useNavigation } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import type { Quote } from '@practice-manager/shared';

import { getQuoteById } from '@/application-client/quotes-gateway';
import { getAppTheme } from '../theme';

const formatEuro = (amount: number): string =>
  `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const formatMinutes = (totalMinutes: number): string => {
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
};

export default function QuoteDetailScreen(): ReactElement {
  const navigation = useNavigation();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const quoteId = Number(idParam);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);
  const [isLoading, setIsLoading] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [isAbsent, setIsAbsent] = useState(false);

  const loadQuote = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(quoteId) || quoteId <= 0) {
      setIsAbsent(true);
      setIsLoading(false);
      Alert.alert('Erreur', 'Identifiant de devis invalide.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
      return;
    }
    setIsLoading(true);
    setIsAbsent(false);
    try {
      const row = await getQuoteById(quoteId);
      if (row == null) {
        setIsAbsent(true);
        Alert.alert('Introuvable', 'Ce devis n’existe pas.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
        return;
      }
      setQuote(row);
    } catch (error) {
      console.error('Quote load failed:', error);
      Alert.alert('Erreur', 'Impossible de charger le devis.');
    } finally {
      setIsLoading(false);
    }
  }, [quoteId, router]);

  useEffect(() => {
    void loadQuote();
  }, [loadQuote]);

  const headerTitle =
    quote?.quoteIdentifier ?? (quote?.id != null ? `Devis #${quote.id}` : 'Détail devis');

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
        <Text style={{ color: theme.colors.textSecondary }}>Identifiant invalide.</Text>
      </View>
    );
  }

  if (!isLoading && isAbsent) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>Devis introuvable.</Text>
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

  const recipientLabel = quote.patientName || quote.manualRecipient?.name || 'Non renseigné';

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Destinataire</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{recipientLabel}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Montant total</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>{formatEuro(quote.totalAmount)}</Text>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Durée totale</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {formatMinutes(quote.totalDuration)}
        </Text>
        {quote.quoteValidityDays != null ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Validité (jours)</Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>{quote.quoteValidityDays}</Text>
          </>
        ) : null}
        {quote.paymentConditions != null && quote.paymentConditions.length > 0 ? (
          <>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Conditions de paiement</Text>
            <Text style={[styles.value, { color: theme.colors.text }]}>{quote.paymentConditions}</Text>
          </>
        ) : null}
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Créé le</Text>
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {quote.createdAt ? new Date(quote.createdAt).toLocaleString('fr-FR') : '—'}
        </Text>
      </View>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Séances</Text>
      {quote.sessions.length === 0 ? (
        <Text style={[styles.muted, { color: theme.colors.textSecondary }]}>Aucune séance.</Text>
      ) : (
        quote.sessions.map((session, index) => (
          <View
            key={session.id ?? index}
            style={[
              styles.sessionRow,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.sessionDate, { color: theme.colors.text }]}>{session.date}</Text>
            <Text style={[styles.sessionMeta, { color: theme.colors.textSecondary }]}>
              {formatEuro(session.price)}
              {session.duration != null ? ` · ${session.duration} min` : ''}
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
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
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
  },
  muted: {
    fontSize: 14,
  },
  sessionRow: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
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
