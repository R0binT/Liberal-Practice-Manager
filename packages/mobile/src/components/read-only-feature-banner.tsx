import { type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';

export type ReadOnlyFeatureBannerProps = Readonly<{
  message: string;
}>;

const ReadOnlyFeatureBanner = (props: ReadOnlyFeatureBannerProps): ReactElement => {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors.surfaceMuted,
          borderColor: theme.colors.border,
        },
      ]}
      accessibilityRole="text"
    >
      <Text style={[styles.text, { color: theme.colors.textSecondary }]}>{props.message}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  text: {
    fontSize: 13,
    lineHeight: 19,
  },
});

export default ReadOnlyFeatureBanner;