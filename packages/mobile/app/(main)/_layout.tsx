import { Drawer } from 'expo-router/drawer';
import { Redirect, usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import AppDrawerContent from '@/components/app-drawer-content';
import { useCommercialAccess } from '@/contexts/commercial-access-context';
import { useSessionGate } from '@/contexts/session-gate-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import { buildDrawerScreenHeaderOptions } from '../stack-screen-options';

export const unstable_settings = {
  initialRouteName: 'patients',
};

/** Drawer screens that embed their own stack header (avoid double app bars). */
const drawerScreensWithNestedStackHeader = new Set<string>([
  'patients',
  'billing',
  'invoice-history',
  'quotes',
  'monthly-revenue',
]);

export default function MainDrawerLayout() {
  const { t } = useTranslation();
  const drawerTitleByRouteName = useMemo(
    (): Record<string, string> => ({
      patients: t('navigation.patients'),
      appointments: t('navigation.appointments'),
      billing: t('navigation.billing'),
      'invoice-history': t('navigation.invoiceHistory'),
      'monthly-revenue': t('navigation.monthlyRevenue'),
      quotes: t('navigation.quotes'),
      'quotes-history': t('navigation.quotesHistory'),
      practitioner: t('navigation.profile'),
      'email-config': t('navigation.emailConfig'),
      settings: t('navigation.settings'),
      security: t('navigation.security'),
      'backup-restore': t('navigation.backupRestore'),
      gdpr: t('navigation.gdpr'),
    }),
    [t]
  );
  const { isAppUnlocked } = useSessionGate();
  const theme = useAppTheme();
  const pathname = usePathname();
  const router = useRouter();
  const { isHydrated, canAccessPath } = useCommercialAccess();
  useEffect(() => {
    if (!isAppUnlocked || !isHydrated) {
      return;
    }
    if (!canAccessPath(pathname)) {
      router.replace('/patients');
    }
  }, [canAccessPath, isAppUnlocked, isHydrated, pathname, router]);
  if (!isAppUnlocked) {
    return <Redirect href="/" />;
  }
  return (
    <Drawer
      drawerContent={(props) => <AppDrawerContent {...props} />}
      screenOptions={({ route }) => ({
        drawerType: 'front',
        headerShown: !drawerScreensWithNestedStackHeader.has(route.name),
        title: drawerTitleByRouteName[route.name] ?? route.name,
        ...buildDrawerScreenHeaderOptions(theme),
        drawerActiveTintColor: theme.colors.primary,
        drawerInactiveTintColor: theme.colors.textSecondary,
        sceneContainerStyle: { backgroundColor: theme.colors.background },
      })}
    />
  );
}
