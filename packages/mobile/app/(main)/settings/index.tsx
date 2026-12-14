import Constants from 'expo-constants';
import { CommercialTier } from '@practice-manager/shared';
import { useCallback, useMemo, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCommercialAccess } from '@/contexts/commercial-access-context';
import {
  type AppLanguageCode,
  type ColorSchemePreference,
  usePreferences,
} from '@/contexts/preferences-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

export default function SettingsScreen(): ReactElement {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { colorSchemePreference, setColorSchemePreference, language, setLanguage } = usePreferences();
  const { snapshot, activateLicense, verifyLicense, clearLicense, setPreviewFree, setPreviewPro } =
    useCommercialAccess();
  const [licenseKey, setLicenseKey] = useState('');
  const [isLicenseBusy, setIsLicenseBusy] = useState(false);
  const appVersion =
    Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '—';
  const isDev = __DEV__;
  const appearanceOptions = useMemo(
    (): readonly { value: ColorSchemePreference; label: string }[] => [
      { value: 'system', label: t('mobile.appearance.system') },
      { value: 'light', label: t('mobile.appearance.light') },
      { value: 'dark', label: t('mobile.appearance.dark') },
    ],
    [t]
  );
  const languageOptions = useMemo(
    (): readonly { value: AppLanguageCode; label: string }[] => [
      { value: 'fr', label: t('settings.language.french') },
      { value: 'en', label: t('settings.language.english') },
    ],
    [t]
  );
  const handleActivate = useCallback(async (): Promise<void> => {
    if (!licenseKey.trim()) {
      Alert.alert(
        t('mobile.settings.alerts.licenseTitle'),
        t('mobile.settings.alerts.enterKey')
      );
      return;
    }
    setIsLicenseBusy(true);
    try {
      await activateLicense(licenseKey.trim());
      setLicenseKey('');
      Alert.alert(
        t('mobile.settings.alerts.licenseTitle'),
        t('mobile.settings.alerts.activationOk')
      );
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : t('mobile.settings.alerts.activationFailed');
      Alert.alert(t('mobile.settings.alerts.errorTitle'), message);
    } finally {
      setIsLicenseBusy(false);
    }
  }, [activateLicense, licenseKey, t]);
  const handleVerify = useCallback(async (): Promise<void> => {
    setIsLicenseBusy(true);
    try {
      await verifyLicense();
      Alert.alert(
        t('mobile.settings.alerts.licenseTitle'),
        t('mobile.settings.alerts.verificationOk')
      );
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : t('mobile.settings.alerts.verificationFailed');
      Alert.alert(t('mobile.settings.alerts.errorTitle'), message);
    } finally {
      setIsLicenseBusy(false);
    }
  }, [t, verifyLicense]);
  const handleClearLicense = useCallback(async (): Promise<void> => {
    Alert.alert(
      t('mobile.settings.alerts.resetLicenseTitle'),
      t('mobile.settings.alerts.resetLicenseMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('mobile.settings.alerts.delete'),
          style: 'destructive',
          onPress: () => {
            void (async (): Promise<void> => {
              try {
                await clearLicense();
                Alert.alert(
                  t('mobile.settings.alerts.licenseTitle'),
                  t('mobile.settings.alerts.clearOk')
                );
              } catch (error) {
                const message = error instanceof Error
                  ? error.message
                  : t('mobile.settings.alerts.errorGeneric');
                Alert.alert(t('mobile.settings.alerts.errorTitle'), message);
              }
            })();
          },
        },
      ]
    );
  }, [clearLicense, t]);
  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[getListCardStyle(theme, false), styles.hero]}>
        <Text style={[styles.kicker, { color: theme.colors.textTertiary }]}>
          {t('mobile.settings.heroKicker')}
        </Text>
        <Text style={[styles.heroTitle, { color: theme.colors.text }]}>{t('settings.title')}</Text>
        <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>
          {t('mobile.settings.versionPrefix')} {appVersion}
        </Text>
      </View>
      <View
        style={[
          getListCardStyle(theme, false),
          styles.securityNotice,
          { borderColor: theme.colors.danger, backgroundColor: theme.colors.surfaceMuted },
        ]}
        accessibilityRole="alert"
      >
        <Text style={[styles.securityNoticeTitle, { color: theme.colors.danger }]}>
          {t('mobile.settings.localDbSecurityTitle')}
        </Text>
        <Text style={[styles.body, { color: theme.colors.textSecondary, marginBottom: 0 }]}>
          {t('mobile.settings.localDbSecurityBody')}
        </Text>
      </View>
      <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
        {t('settings.appearance.title')}
      </Text>
      <View style={[getListCardStyle(theme, false), styles.card]}>
        {appearanceOptions.map((opt) => {
          const selected = colorSchemePreference === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => setColorSchemePreference(opt.value)}
              style={({ pressed }) => [
                styles.choiceRow,
                {
                  backgroundColor: selected
                    ? theme.colors.primarySurface
                    : pressed
                      ? theme.colors.surfaceAlt
                      : 'transparent',
                  borderColor: selected ? theme.colors.primary : theme.colors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={opt.label}
            >
              <Text
                style={[
                  styles.choiceLabel,
                  { color: theme.colors.text, fontWeight: selected ? '600' : '500' },
                ]}
              >
                {opt.label}
              </Text>
              {selected ? <Text style={{ color: theme.colors.primary }}>✓</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
        {t('settings.language.title')}
      </Text>
      <View style={[getListCardStyle(theme, false), styles.card]}>
        {languageOptions.map((opt) => {
          const selected = language === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => setLanguage(opt.value)}
              style={({ pressed }) => [
                styles.choiceRow,
                {
                  backgroundColor: selected
                    ? theme.colors.primarySurface
                    : pressed
                      ? theme.colors.surfaceAlt
                      : 'transparent',
                  borderColor: selected ? theme.colors.primary : theme.colors.borderSubtle,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={opt.label}
            >
              <Text
                style={[
                  styles.choiceLabel,
                  { color: theme.colors.text, fontWeight: selected ? '600' : '500' },
                ]}
              >
                {opt.label}
              </Text>
              {selected ? <Text style={{ color: theme.colors.primary }}>✓</Text> : null}
            </Pressable>
          );
        })}
        <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
          {t('mobile.settings.languageHint')}
        </Text>
      </View>
      <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
        {t('mobile.settings.sectionLicense')}
      </Text>
      <View style={[getListCardStyle(theme, false), styles.card]}>
        <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
          {t('mobile.settings.currentOffer')}{' '}
          <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
            {snapshot.tier === CommercialTier.PRO
              ? t('mobile.settings.tierPro')
              : t('mobile.settings.tierFree')}
          </Text>
          {snapshot.verificationSource === 'offline-dev-key'
            ? t('mobile.settings.devKeySuffix')
            : ''}
        </Text>
        <TextInput
          value={licenseKey}
          onChangeText={setLicenseKey}
          placeholder={t('mobile.settings.licensePlaceholder')}
          placeholderTextColor={theme.colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          style={[
            styles.input,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.borderSubtle,
              color: theme.colors.text,
            },
          ]}
          accessibilityLabel={t('mobile.settings.licenseKeyA11y')}
        />
        <View style={styles.rowButtons}>
          <Pressable
            onPress={() => void handleActivate()}
            disabled={isLicenseBusy}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: theme.colors.primary,
                opacity: isLicenseBusy ? 0.65 : pressed ? 0.92 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.settings.activateA11y')}
          >
            {isLicenseBusy ? (
              <ActivityIndicator color={theme.colors.primaryText} />
            ) : (
              <Text style={[styles.primaryBtnText, { color: theme.colors.primaryText }]}>
                {t('mobile.settings.activate')}
              </Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => void handleVerify()}
            disabled={isLicenseBusy}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: theme.colors.primary,
                backgroundColor: pressed ? theme.colors.primarySurface : theme.colors.surfaceMuted,
                opacity: isLicenseBusy ? 0.65 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.settings.verifyA11y')}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.colors.primary }]}>
              {t('mobile.settings.verify')}
            </Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => void handleClearLicense()}
          style={({ pressed }) => [styles.linkBtn, { opacity: pressed ? 0.7 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.settings.clearLicenseA11y')}
        >
          <Text style={[styles.linkText, { color: theme.colors.danger }]}>
            {t('mobile.settings.clearLicenseLocal')}
          </Text>
        </Pressable>
      </View>
      {isDev ? (
        <>
          <Text style={[styles.sectionLabel, { color: theme.colors.textTertiary }]}>
            {t('mobile.settings.sectionDev')}
          </Text>
          <View style={[getListCardStyle(theme, false), styles.card]}>
            <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
              {t('mobile.settings.devPreviewHint')}
            </Text>
            <View style={styles.rowButtons}>
              <Pressable
                onPress={() => void setPreviewFree()}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    flex: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: pressed ? theme.colors.surfaceAlt : theme.colors.surfaceMuted,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('mobile.settings.previewFreeA11y')}
              >
                <Text style={[styles.secondaryBtnText, { color: theme.colors.text }]}>
                  {t('mobile.settings.previewFree')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void setPreviewPro()}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    flex: 1,
                    borderColor: theme.colors.primary,
                    backgroundColor: pressed ? theme.colors.primarySurface : theme.colors.surfaceMuted,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('mobile.settings.previewProA11y')}
              >
                <Text style={[styles.secondaryBtnText, { color: theme.colors.primary }]}>
                  {t('mobile.settings.previewPro')}
                </Text>
              </Pressable>
            </View>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  hero: {
    marginBottom: 20,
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
  },
  meta: {
    marginTop: 8,
    fontSize: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginTop: 4,
  },
  card: {
    marginBottom: 20,
    paddingVertical: 8,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  choiceLabel: {
    fontSize: 16,
  },
  hint: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  rowButtons: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  linkBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 15,
    fontWeight: '600',
  },
  securityNotice: {
    marginBottom: 20,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  securityNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
});
