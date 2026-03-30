import { type ColorSchemeName } from 'react-native';

type ThemeMode = 'light' | 'dark';

export type AppTheme = Readonly<{
  mode: ThemeMode;
  colors: Readonly<{
    background: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textSecondary: string;
    primary: string;
    primaryText: string;
    danger: string;
  }>;
  spacing: Readonly<{
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  }>;
  radius: Readonly<{
    sm: number;
    md: number;
    lg: number;
  }>;
  shadow: Readonly<{
    card: Readonly<{
      shadowColor: string;
      shadowOpacity: number;
      shadowRadius: number;
      shadowOffset: Readonly<{ width: number; height: number }>;
      elevation: number;
    }>;
  }>;
}>;

const getThemeMode = (colorScheme: ColorSchemeName): ThemeMode =>
  colorScheme === 'dark' ? 'dark' : 'light';

/**
 * Mobile theme tokens aligned with the desktop design system:
 * - primary ~ desktop blue
 * - neutrals tuned for readability
 */
export const getAppTheme = (colorScheme: ColorSchemeName): AppTheme => {
  const mode = getThemeMode(colorScheme);
  const isDark = mode === 'dark';

  return {
    mode,
    colors: {
      background: isDark ? '#0B1220' : '#F6F7FB',
      surface: isDark ? '#121B2E' : '#FFFFFF',
      surfaceAlt: isDark ? '#0F172A' : '#F1F5F9',
      border: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.12)',
      text: isDark ? 'rgba(255,255,255,0.92)' : '#0F172A',
      textSecondary: isDark ? 'rgba(255,255,255,0.68)' : 'rgba(15,23,42,0.62)',
      primary: '#2563EB',
      primaryText: '#FFFFFF',
      danger: '#DC2626',
    },
    spacing: { xs: 6, sm: 10, md: 14, lg: 18, xl: 24 },
    radius: { sm: 10, md: 14, lg: 18 },
    shadow: {
      card: {
        shadowColor: '#000000',
        shadowOpacity: isDark ? 0.35 : 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
      },
    },
  };
};

