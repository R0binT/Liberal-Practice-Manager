import { useRouter } from 'expo-router';
import { useMemo, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import InfoScrollScreen from '@/components/info-scroll-screen';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function GdprScreen(): ReactElement {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useAppTheme();
  const paragraphs = useMemo(
    () => [t('mobile.screens.gdpr.paragraph1'), t('mobile.screens.gdpr.paragraph2')],
    [t]
  );
  const bullets = useMemo(
    () => [t('mobile.screens.gdpr.bullet1'), t('mobile.screens.gdpr.bullet2')],
    [t]
  );
  return (
    <InfoScrollScreen
      title={t('navigation.gdpr')}
      paragraphs={paragraphs}
      bullets={bullets}
      footer={
        <Pressable
          onPress={() => router.push('/patients')}
          style={({ pressed }) => [
            styles.cta,
            {
              backgroundColor: theme.colors.primary,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.gdpr.openPatientsA11y')}
        >
          <Text style={[styles.ctaText, { color: theme.colors.primaryText }]}>
            {t('mobile.screens.gdpr.openPatients')}
          </Text>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  cta: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
