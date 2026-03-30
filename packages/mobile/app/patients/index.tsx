import { View, Text, FlatList, StyleSheet, useColorScheme } from 'react-native';
import { useEffect, useState } from 'react';
import type { Patient } from '@practice-manager/shared';

import { getAppTheme } from '../theme';

export default function PatientsScreen() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

  useEffect(() => {
    // TODO: Charger les patients depuis la base SQLite (expo-sqlite)
    // Pour l'instant, liste vide
    setPatients([]);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={patients}
        keyExtractor={(item) => (item.id ?? 0).toString()}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyWrap,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aucun patient</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              Synchronisation à venir.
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
          >
            <Text style={[styles.name, { color: theme.colors.text }]}>
              {item.firstName} {item.lastName}
            </Text>
          </View>
        )}
        contentContainerStyle={
          patients.length === 0 ? styles.listEmptyContainer : styles.listContainer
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
  item: {
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  name: {
    fontSize: 16,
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
