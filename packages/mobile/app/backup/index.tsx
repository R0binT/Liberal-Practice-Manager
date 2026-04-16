import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useCallback, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';

import { importDesktopBackupJson } from '@/application-client/data-backup-gateway';
import { getAppTheme } from '../theme';

export default function BackupScreen(): ReactElement {
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);
  const [isImporting, setIsImporting] = useState(false);

  const handleImportJson = useCallback(async (): Promise<void> => {
    if (Platform.OS === 'web') {
      Alert.alert(
        'Non disponible',
        'L’import d’un fichier JSON n’est pas pris en charge sur le web dans cette version.'
      );
      return;
    }
    setIsImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', 'text/json'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) {
        return;
      }
      const asset = result.assets[0];
      if (asset?.uri == null) {
        Alert.alert('Erreur', 'Impossible de lire le fichier sélectionné.');
        return;
      }
      const json = await FileSystem.readAsStringAsync(asset.uri);
      await importDesktopBackupJson(json);
      Alert.alert(
        'Import terminé',
        'Les patients, séances de facturation, praticien, factures et devis du fichier ont remplacé les données locales sur cet appareil.'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Import impossible.';
      console.error('Backup import failed:', error);
      Alert.alert('Erreur', message);
    } finally {
      setIsImporting(false);
    }
  }, []);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: theme.colors.text }]}>Sauvegarde bureau → mobile</Text>
      <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
        Sur le bureau, les champs sensibles sont chiffrés dans la base SQLite. L’export JSON utilise
        déjà les données déchiffrées (menu d’export / sauvegarde). Ce mobile n’implémente pas la
        lecture d’un fichier « facturation.db » brut : importez uniquement le fichier JSON exporté
        depuis l’application desktop.
      </Text>
      <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
        L’import remplace entièrement les patients, séances (`billing_sessions`), fiche praticien,
        factures, devis et compteurs enregistrés dans la base SQLite de cette application mobile.
      </Text>
      <Pressable
        onPress={() => void handleImportJson()}
        disabled={isImporting}
        style={[
          styles.button,
          {
            backgroundColor: theme.colors.primary,
            opacity: isImporting ? 0.65 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Importer un fichier JSON exporté depuis le bureau"
      >
        {isImporting ? (
          <ActivityIndicator color={theme.colors.primaryText} />
        ) : (
          <Text style={[styles.buttonText, { color: theme.colors.primaryText }]}>
            Choisir un fichier JSON…
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 14,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 14,
  },
  button: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
