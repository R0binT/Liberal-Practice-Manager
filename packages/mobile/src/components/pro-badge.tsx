import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

export type ProBadgeProps = Readonly<{
  compact?: boolean;
}>;

const ProBadge = (props: ProBadgeProps): ReactElement => {
  const { t } = useTranslation();
  return (
    <View
      style={[styles.wrap, props.compact ? styles.wrapCompact : styles.wrapDefault]}
      accessibilityRole="text"
      accessibilityLabel={t('mobile.drawer.proTitle')}
    >
      <Text style={[styles.text, props.compact ? styles.textCompact : styles.textDefault]}>PRO</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 999,
    backgroundColor: '#facc15',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  wrapDefault: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  wrapCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: {
    color: '#1f2937',
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  textDefault: {
    fontSize: 10,
  },
  textCompact: {
    fontSize: 9,
  },
});

export default ProBadge;
