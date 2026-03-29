import { View, Text, FlatList, StyleSheet } from 'react-native';
import { useEffect, useState } from 'react';
import type { Patient } from '@practice-manager/shared';

export default function PatientsScreen() {
  const [patients, setPatients] = useState<Patient[]>([]);

  useEffect(() => {
    // TODO: Charger les patients depuis la base SQLite (expo-sqlite)
    // Pour l'instant, liste vide
    setPatients([]);
  }, []);

  return (
    <View style={styles.container}>
      <FlatList
        data={patients}
        keyExtractor={(item) => (item.id ?? 0).toString()}
        ListEmptyComponent={
          <Text style={styles.empty}>Aucun patient. Synchronisation à venir.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Text style={styles.name}>
              {item.firstName} {item.lastName}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
  },
  item: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  name: {
    fontSize: 16,
  },
  empty: {
    textAlign: 'center',
    color: '#999',
    marginTop: 40,
  },
});
