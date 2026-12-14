import Constants from 'expo-constants';
import { useMemo, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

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
  const appVersion =
    Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '—';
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
