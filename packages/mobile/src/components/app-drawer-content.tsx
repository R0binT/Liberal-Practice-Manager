import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { DrawerContentScrollView } from '@react-navigation/drawer';
import { type Href, usePathname, useRouter } from 'expo-router';
import { type ReactElement, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCommercialAccess } from '@/contexts/commercial-access-context';
import { useSessionGate } from '@/contexts/session-gate-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import ProBadge from '@/components/pro-badge';

type NavItem = Readonly<{
  readonly path: string;
  readonly label: string;
}>;

type NavGroup = Readonly<{
  readonly title: string;
  readonly items: readonly NavItem[];
}>;

const AppDrawerContent = (props: DrawerContentComponentProps): ReactElement => {
  const { t } = useTranslation();
  const navGroups = useMemo(
    (): readonly NavGroup[] => [
      {
        title: t('navigation.group.patients'),
        items: [
          { path: '/patients', label: t('navigation.patients') },
          { path: '/appointments', label: t('navigation.appointments') },
        ],
      },
      {
        title: t('navigation.group.invoices'),
        items: [
          { path: '/billing', label: t('navigation.billing') },
          { path: '/invoice-history', label: t('navigation.invoiceHistory') },
          { path: '/monthly-revenue', label: t('navigation.monthlyRevenue') },
        ],
      },
      {
        title: t('navigation.group.quotes'),
        items: [
          { path: '/quotes', label: t('navigation.quotes') },
          { path: '/quotes-history', label: t('navigation.quotesHistory') },
        ],
      },
      {
        title: t('navigation.group.settings'),
        items: [
          { path: '/practitioner', label: t('navigation.profile') },
          { path: '/email-config', label: t('navigation.emailConfig') },
          { path: '/settings', label: t('navigation.settings') },
          { path: '/security', label: t('navigation.security') },
          { path: '/backup-restore', label: t('navigation.backupRestore') },
        ],
      },
      {
        title: t('navigation.group.gdpr'),
        items: [{ path: '/gdpr', label: t('navigation.gdpr') }],
      },
    ],
    [t]
  );
  const router = useRouter();
  const pathname = usePathname();
  const { lockApp } = useSessionGate();
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const { canAccessPath } = useCommercialAccess();
  const handleNavigate = (path: string): void => {
    if (!canAccessPath(path)) {
      Alert.alert(
        t('mobile.drawer.proTitle'),
        t('mobile.drawer.proMessage'),
        [
          { text: t('common.ok'), style: 'cancel' },
          { text: t('mobile.drawer.settingsButton'), onPress: () => router.push('/settings' as Href) },
        ]
      );
      props.navigation.closeDrawer();
      return;
    }
    router.push(path as Href);
    props.navigation.closeDrawer();
  };
  const handleLock = (): void => {
    lockApp();
    props.navigation.closeDrawer();
    router.replace('/');
  };
  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: Math.max(insets.top, theme.spacing.lg),
          paddingBottom: insets.bottom + theme.spacing.xl,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View style={[styles.brandCard, { backgroundColor: theme.colors.surfaceMuted }]}>
        <View
          style={[
            styles.logoMark,
            {
              backgroundColor: theme.colors.primarySurface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={[styles.logoText, { color: theme.colors.primary }]}>CL</Text>
        </View>
        <View style={styles.brandTextCol}>
          <Text style={[styles.brandTitle, { color: theme.colors.text }]}>
            {t('mobile.drawer.brandTitle')}
          </Text>
          <Text style={[styles.brandSubtitle, { color: theme.colors.textSecondary }]}>
            {t('mobile.drawer.brandSubtitle')}
          </Text>
        </View>
      </View>
      {navGroups.map((group, groupIndex) => (
        <View key={group.title} style={styles.group}>
          {groupIndex > 0 ? (
            <View style={[styles.groupRule, { backgroundColor: theme.colors.borderSubtle }]} />
          ) : null}
          <Text style={[styles.groupTitle, { color: theme.colors.textTertiary }]}>{group.title}</Text>
          {group.items.map((item) => {
            const isActive =
              pathname === item.path ||
              (item.path.length > 1 && pathname.startsWith(`${item.path}/`));
            const hasAccess = canAccessPath(item.path);
            return (
              <Pressable
                key={item.path}
                onPress={() => handleNavigate(item.path)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed
                      ? theme.colors.surfaceAlt
                      : isActive
                        ? theme.colors.primarySurface
                        : 'transparent',
                    borderColor: isActive ? theme.colors.primary : 'transparent',
                    opacity: hasAccess ? 1 : 0.55,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: isActive, disabled: !hasAccess }}
              >
                <Text
                  style={[
                    styles.rowLabel,
                    {
                      color: hasAccess ? theme.colors.text : theme.colors.textSecondary,
                      fontWeight: isActive ? '600' : '500',
                    },
                  ]}
                  numberOfLines={2}
                >
                  {item.label}
                </Text>
                <View style={styles.rowEnd}>
                  {!hasAccess ? (
                    <View style={styles.proBadgeWrap}>
                      <ProBadge compact />
                    </View>
                  ) : null}
                  <Text style={[styles.chevron, { color: theme.colors.textTertiary }]}>›</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={[styles.lockWrap, { borderTopColor: theme.colors.border }]}>
        <Pressable
          onPress={handleLock}
          style={({ pressed }) => [
            styles.lockButton,
            {
              backgroundColor: pressed ? theme.colors.surfaceAlt : theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.drawer.lockA11y')}
        >
          <Text style={[styles.lockButtonText, { color: theme.colors.text }]}>
            {t('mobile.drawer.lock')}
          </Text>
        </Pressable>
      </View>
    </DrawerContentScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
  },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 14,
    borderRadius: 16,
    gap: 14,
  },
  logoMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandTextCol: {
    flex: 1,
    minWidth: 0,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  brandSubtitle: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  group: {
    paddingHorizontal: 10,
    marginTop: 4,
  },
  groupRule: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 6,
    marginBottom: 10,
    marginTop: 4,
  },
  groupTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    paddingRight: 8,
    lineHeight: 20,
  },
  rowEnd: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  proBadgeWrap: {
    marginRight: 8,
  },
  chevron: {
    fontSize: 22,
    fontWeight: '300',
    marginTop: -2,
  },
  lockWrap: {
    marginTop: 16,
    marginHorizontal: 12,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  lockButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});

export default AppDrawerContent;
