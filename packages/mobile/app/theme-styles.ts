import { StyleSheet } from 'react-native';

import type { AppTheme } from './theme';

/** Search field used on list screens (patients, billing, invoices, …). */
export const getSearchFieldStyle = (theme: AppTheme) =>
  ({
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.borderSubtle,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.lg + 4,
    paddingVertical: theme.spacing.md + 2,
    fontSize: theme.type.body,
    backgroundColor: theme.colors.surfaceMuted,
    color: theme.colors.text,
  }) as const;

/** Primary list / card row. */
export const getListCardStyle = (theme: AppTheme, pressed: boolean) =>
  ({
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.lg,
    ...(pressed ? theme.shadow.cardRaised : theme.shadow.card),
  }) as const;

export const getModalHeaderStyle = (theme: AppTheme) =>
  ({
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  }) as const;
