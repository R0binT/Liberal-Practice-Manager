import type { DrawerNavigationOptions } from '@react-navigation/drawer';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { StyleSheet } from 'react-native';

import type { AppTheme } from './theme';

type DefaultStackOptions = Pick<
  NativeStackNavigationOptions,
  'headerShadowVisible' | 'headerStyle' | 'headerTintColor' | 'headerTitleStyle' | 'contentStyle'
>;

/**
 * React Navigation types `headerStyle` / `headerTitleStyle` narrower than runtime;
 * borders and letterSpacing still apply on native headers.
 */
export const buildDefaultStackScreenOptions = (theme: AppTheme): DefaultStackOptions => ({
  headerShadowVisible: false,
  headerStyle: {
    backgroundColor: theme.colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  } as NativeStackNavigationOptions['headerStyle'],
  headerTintColor: theme.colors.primary,
  headerTitleStyle: {
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 17,
    letterSpacing: -0.2,
  } as NativeStackNavigationOptions['headerTitleStyle'],
  contentStyle: { backgroundColor: theme.colors.background },
});

type DrawerHeaderSubset = Pick<
  DrawerNavigationOptions,
  'headerShadowVisible' | 'headerStyle' | 'headerTintColor' | 'headerTitleStyle'
>;

export const buildDrawerScreenHeaderOptions = (theme: AppTheme): DrawerHeaderSubset => ({
  headerShadowVisible: false,
  headerStyle: {
    backgroundColor: theme.colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  } as DrawerNavigationOptions['headerStyle'],
  headerTintColor: theme.colors.primary,
  headerTitleStyle: {
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 17,
    letterSpacing: -0.2,
  } as DrawerNavigationOptions['headerTitleStyle'],
});
