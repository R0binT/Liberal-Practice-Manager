import { type ReactElement, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../app/theme-styles';

export type InfoScrollScreenProps = Readonly<{
  title: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
  footnoteTitle?: string;
  footnoteText?: string;
  footer?: ReactNode;
}>;

const InfoScrollScreen = (props: InfoScrollScreenProps): ReactElement => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const footnoteTitle = props.footnoteTitle ?? t('mobile.screens.info.defaultFootnoteTitle');
  const footnoteText = props.footnoteText ?? t('mobile.screens.info.defaultFootnoteText');
  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[getListCardStyle(theme, false), styles.titleBlock]}>
        <Text style={[styles.kicker, { color: theme.colors.textTertiary }]}>
          {t('mobile.screens.info.kicker')}
        </Text>
        <Text style={[styles.title, { color: theme.colors.text }]}>{props.title}</Text>
      </View>
      {props.paragraphs.map((paragraph, index) => (
        <Text
          key={index}
          style={[styles.paragraph, { color: theme.colors.textSecondary }]}
        >
          {paragraph}
        </Text>
      ))}
      {props.bullets != null && props.bullets.length > 0 ? (
        <View
          style={[
            getListCardStyle(theme, false),
            styles.bulletCard,
            { borderColor: theme.colors.borderSubtle },
          ]}
        >
          {props.bullets.map((line, index) => (
            <View key={index} style={styles.bulletRow}>
              <Text style={[styles.bulletMark, { color: theme.colors.primary }]}>✓</Text>
              <Text style={[styles.bulletText, { color: theme.colors.text }]}>{line}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {props.footer != null ? <View style={styles.footerWrap}>{props.footer}</View> : null}
      <View
        style={[
          styles.note,
          {
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surfaceMuted,
          },
        ]}
      >
        <Text style={[styles.noteTitle, { color: theme.colors.text }]}>{footnoteTitle}</Text>
        <Text style={[styles.noteText, { color: theme.colors.textSecondary }]}>{footnoteText}</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  titleBlock: {
    marginBottom: 20,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 14,
  },
  bulletCard: {
    marginBottom: 20,
    paddingVertical: 4,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  bulletMark: {
    fontSize: 15,
    fontWeight: '700',
    width: 28,
    marginTop: 1,
  },
  bulletText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
  },
  footerWrap: {
    marginBottom: 16,
  },
  note: {
    marginTop: 8,
    padding: 16,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  noteTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  noteText: {
    fontSize: 14,
    lineHeight: 21,
  },
});

export default InfoScrollScreen;
