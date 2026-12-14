import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import InfoScrollScreen from '@/components/info-scroll-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  clearOptionalAppPassphrase,
  loadOptionalAppPassphrase,
  saveOptionalAppPassphrase,
} from '@/lib/optional-app-passphrase-storage';
import { getListCardStyle } from '../../theme-styles';

export default function SecurityScreen(): ReactElement {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [passphraseDraft, setPassphraseDraft] = useState('');
  const [hasStoredPassphrase, setHasStoredPassphrase] = useState(false);

  useEffect(() => {
    void (async (): Promise<void> => {
      const stored = await loadOptionalAppPassphrase();
      setHasStoredPassphrase(stored != null);
    })();
  }, []);

  const paragraphs = useMemo(
    () => [
      t('mobile.screens.security.paragraph1'),
      t('mobile.screens.security.paragraph2'),
      t('mobile.screens.security.plaintextDbWarning'),
    ],
    [t]
  );
  const bullets = useMemo(
    () => [
      t('mobile.screens.security.bullet1'),
      t('mobile.screens.security.bullet2'),
      t('mobile.screens.security.bullet3'),
      t('mobile.screens.security.bulletPlaintext'),
    ],
    [t]
  );

  const handleSavePassphrase = useCallback(async (): Promise<void> => {
    await saveOptionalAppPassphrase(passphraseDraft);
    const stored = await loadOptionalAppPassphrase();
    setHasStoredPassphrase(stored != null);
    setPassphraseDraft('');
    Alert.alert(
      t('mobile.screens.security.passphraseSavedTitle'),
      t('mobile.screens.security.passphraseSavedBody')
    );
  }, [passphraseDraft, t]);

  const handleClearPassphrase = useCallback(async (): Promise<void> => {
    Alert.alert(
      t('mobile.screens.security.passphraseClearTitle'),
      t('mobile.screens.security.passphraseClearBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('mobile.settings.alerts.delete'),
          style: 'destructive',
          onPress: () => {
            void (async (): Promise<void> => {
              await clearOptionalAppPassphrase();
              setHasStoredPassphrase(false);
              setPassphraseDraft('');
            })();
          },
        },
      ]
    );
  }, [t]);

  const passphraseFooter = (
    <View style={[getListCardStyle(theme, false), styles.passphraseCard]}>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
        {t('mobile.screens.security.passphraseSectionTitle')}
      </Text>
      <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
        {t('mobile.screens.security.passphraseSectionHint')}
      </Text>
      <TextInput
        value={passphraseDraft}
        onChangeText={setPassphraseDraft}
        placeholder={t('mobile.screens.security.passphrasePlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        secureTextEntry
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
        accessibilityLabel={t('mobile.screens.security.passphraseA11y')}
      />
      <View style={styles.row}>
        <Pressable
          onPress={() => void handleSavePassphrase()}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: theme.colors.primary,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.security.passphraseSaveA11y')}
        >
          <Text style={[styles.primaryBtnText, { color: theme.colors.primaryText }]}>
            {t('mobile.screens.security.passphraseSave')}
          </Text>
        </Pressable>
        {hasStoredPassphrase ? (
          <Pressable
            onPress={() => void handleClearPassphrase()}
            style={({ pressed }) => [styles.linkBtn, { opacity: pressed ? 0.75 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.security.passphraseClearA11y')}
          >
            <Text style={[styles.linkText, { color: theme.colors.danger }]}>
              {t('mobile.screens.security.passphraseClear')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  return (
    <InfoScrollScreen
      title={t('navigation.security')}
      paragraphs={paragraphs}
      bullets={bullets}
      footnoteTitle={t('mobile.screens.security.footnoteTitle')}
      footnoteText={t('mobile.screens.security.footnoteText')}
      footer={passphraseFooter}
    />
  );
}

const styles = StyleSheet.create({
  passphraseCard: {
    paddingVertical: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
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
  row: {
    gap: 8,
  },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  linkBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 15,
    fontWeight: '600',
  },
});