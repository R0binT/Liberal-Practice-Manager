import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { exportFullSnapshot, importDesktopBackupJson } from '@/application-client';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

const buildExportFilename = (): string => {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `cabinet-liberal-export-${stamp}.json`;
};

export default function BackupRestoreScreen(): ReactElement {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleExportJson = useCallback(async (): Promise<void> => {
    if (Platform.OS === 'web') {
      Alert.alert(t('mobile.screens.backup.webUnavailableTitle'), t('mobile.screens.backup.webExportBody'));
      return;
    }
    setIsExporting(true);
    try {
      const snapshot = await exportFullSnapshot();
      const json = JSON.stringify(snapshot, null, 2);
      const filename = buildExportFilename();
      const baseDir = FileSystem.cacheDirectory;
      if (baseDir == null) {
        Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.backup.cacheDirError'));
        return;
      }
      const targetUri = `${baseDir}${filename}`;
      await FileSystem.writeAsStringAsync(targetUri, json, { encoding: FileSystem.EncodingType.UTF8 });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert(
          t('mobile.screens.backup.exportSavedTitle'),
          t('mobile.screens.backup.exportSavedBody', { filename })
        );
        return;
      }
      await Sharing.shareAsync(targetUri, {
        mimeType: 'application/json',
        dialogTitle: t('mobile.screens.backup.shareDialogTitle'),
        UTI: 'public.json',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : t('mobile.screens.backup.exportFailed');
      console.error('Backup export failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), message);
    } finally {
      setIsExporting(false);
    }
  }, [t]);

  const handleImportJson = useCallback(async (): Promise<void> => {
    if (Platform.OS === 'web') {
      Alert.alert(t('mobile.screens.backup.webUnavailableTitle'), t('mobile.screens.backup.webImportBody'));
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
        Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.backup.importReadError'));
        return;
      }
      const json = await FileSystem.readAsStringAsync(asset.uri);
      await importDesktopBackupJson(json);
      Alert.alert(t('mobile.screens.backup.importDoneTitle'), t('mobile.screens.backup.importDoneBody'));
    } catch (error) {
      const message = error instanceof Error ? error.message : t('mobile.screens.backup.importFailed');
      console.error('Backup import failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), message);
    } finally {
      setIsImporting(false);
    }
  }, [t]);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[getListCardStyle(theme, false), styles.hero]}>
        <Text style={[styles.kicker, { color: theme.colors.textTertiary }]}>
          {t('mobile.screens.backup.dataKicker')}
        </Text>
        <Text style={[styles.heroTitle, { color: theme.colors.text }]}>
          {t('mobile.screens.backup.heroTitle')}
        </Text>
        <Text style={[styles.heroBody, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.backup.heroBody')}
        </Text>
      </View>

      <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
        {t('mobile.screens.backup.exportSection')}
      </Text>
      <View style={[getListCardStyle(theme, false), styles.sectionCard]}>
        <Text style={[styles.sectionText, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.backup.exportHelp')}
        </Text>
        <Pressable
          onPress={() => void handleExportJson()}
          disabled={isExporting}
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: theme.colors.primary,
              opacity: isExporting ? 0.65 : pressed ? 0.92 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.backup.exportA11y')}
        >
          {isExporting ? (
            <ActivityIndicator color={theme.colors.primaryText} />
          ) : (
            <Text style={[styles.primaryButtonText, { color: theme.colors.primaryText }]}>
              {t('mobile.screens.backup.exportButton')}
            </Text>
          )}
        </Pressable>
      </View>

      <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
        {t('mobile.screens.backup.importSection')}
      </Text>
      <View style={[getListCardStyle(theme, false), styles.sectionCard]}>
        <Text style={[styles.sectionText, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.backup.importHelp')}
        </Text>
        <Text style={[styles.warning, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.backup.importWarning')}
        </Text>
        <Pressable
          onPress={() => void handleImportJson()}
          disabled={isImporting}
          style={({ pressed }) => [
            styles.outlineButton,
            {
              borderColor: theme.colors.primary,
              backgroundColor: pressed ? theme.colors.primarySurface : theme.colors.surfaceMuted,
              opacity: isImporting ? 0.65 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.backup.importA11y')}
        >
          {isImporting ? (
            <ActivityIndicator color={theme.colors.primary} />
          ) : (
            <Text style={[styles.outlineButtonText, { color: theme.colors.primary }]}>
              {t('mobile.screens.backup.importButton')}
            </Text>
          )}
        </Pressable>
      </View>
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
  hero: {
    marginBottom: 24,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  heroBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionCard: {
    marginBottom: 20,
  },
  sectionText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 14,
  },
  warning: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
    fontWeight: '500',
  },
  primaryButton: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  outlineButton: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  outlineButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
