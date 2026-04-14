import { alpha, createTheme } from '@mui/material/styles';

const PRIMARY_LIGHT = '#3a6aa3';
const PRIMARY_DARK_MODE = '#8fb6e6';
const SECONDARY_LIGHT = '#5c6bc0';
const SECONDARY_DARK = '#b3c0ff';

/** Light mode: soft blue-gray canvas (no pure white) to reduce glare. */
const LIGHT_BG_CANVAS = '#e4e7ed';
const LIGHT_BG_PAPER = '#eceff4';
const LIGHT_TEXT_PRIMARY = 'rgba(38, 44, 55, 0.92)';
const LIGHT_TEXT_SECONDARY = 'rgba(38, 44, 55, 0.58)';
const LIGHT_DIVIDER = 'rgba(38, 44, 55, 0.1)';

/** Light mode: input fill slightly below `paper` so fields read clearly (not flat white). */
export const LIGHT_INPUT_SURFACE = '#dce0e9';
const LIGHT_INPUT_BORDER = 'rgba(38, 44, 55, 0.26)';
const LIGHT_INPUT_BORDER_HOVER = 'rgba(38, 44, 55, 0.38)';
const CONTROL_BORDER_RADIUS = 'var(--input-border-radius)';
const CONTROL_HEIGHT_PX = 40;
const MOBILE_CONTROL_HEIGHT_PX = 32;

/**
 * MUI dashboard-style theme: neutral surfaces, primary accent, aligned with MUI template defaults.
 * Still respects light/dark document class via MuiThemeProvider mode.
 */
export const createAppTheme = (mode: 'light' | 'dark') =>
  createTheme({
    palette: {
      mode,
      primary: { main: mode === 'dark' ? PRIMARY_DARK_MODE : PRIMARY_LIGHT },
      secondary: { main: mode === 'light' ? SECONDARY_LIGHT : SECONDARY_DARK },
      error: { main: mode === 'light' ? '#cf4545' : '#e57676' },
      success: { main: '#2e7d32' },
      warning: { main: '#ed6c02' },
      info: { main: mode === 'light' ? '#0288d1' : '#29b6f6' },
      background:
        mode === 'light'
          ? { default: LIGHT_BG_CANVAS, paper: LIGHT_BG_PAPER }
          : { default: '#121212', paper: '#1e1e1e' },
      text:
        mode === 'light'
          ? { primary: LIGHT_TEXT_PRIMARY, secondary: LIGHT_TEXT_SECONDARY }
          : { primary: '#ffffff', secondary: 'rgba(255, 255, 255, 0.7)' },
      divider: mode === 'light' ? LIGHT_DIVIDER : 'rgba(255, 255, 255, 0.12)',
    },
    typography: {
      fontFamily: [
        'Roboto',
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Helvetica',
        'Arial',
        'sans-serif',
      ].join(','),
      fontSize: 14,
      h6: { fontWeight: 600, fontSize: '1.125rem' },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    },
    shape: { borderRadius: 8 },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: ({ theme }) => ({
            textTransform: 'none',
            fontWeight: 500,
            borderRadius: 'var(--btn-border-radius)',
            transition: theme.transitions.create(
              ['background-color', 'border-color', 'color', 'box-shadow', 'transform'],
              {
                duration: theme.transitions.duration.shortest,
              }
            ),
            [theme.breakpoints.down('md')]: {
              minHeight: MOBILE_CONTROL_HEIGHT_PX,
              paddingTop: theme.spacing(0.375),
              paddingBottom: theme.spacing(0.375),
              paddingLeft: theme.spacing(1),
              paddingRight: theme.spacing(1),
              fontSize: '0.75rem',
            },
          }),
          containedPrimary: ({ theme }) => ({
            color: theme.palette.mode === 'light' ? '#ffffff' : theme.palette.background.default,
            boxShadow:
              theme.palette.mode === 'light'
                ? '0 1px 2px rgba(47, 95, 154, 0.28), 0 4px 12px rgba(47, 95, 154, 0.22)'
                : '0 1px 2px rgba(143, 182, 230, 0.24)',
            '&:hover': {
              backgroundColor: theme.palette.mode === 'light' ? '#315886' : '#9fc3ef',
              boxShadow:
                theme.palette.mode === 'light'
                  ? '0 2px 6px rgba(47, 95, 154, 0.3), 0 8px 16px rgba(47, 95, 154, 0.24)'
                  : '0 1px 3px rgba(143, 182, 230, 0.28)',
              transform: 'translateY(-1px)',
            },
          }),
          containedSecondary: ({ theme }) => ({
            color: theme.palette.mode === 'light' ? '#ffffff' : theme.palette.background.default,
            backgroundColor: theme.palette.mode === 'light' ? SECONDARY_LIGHT : '#a6b7ff',
            boxShadow:
              theme.palette.mode === 'light'
                ? '0 1px 2px rgba(92, 107, 192, 0.25), 0 4px 12px rgba(92, 107, 192, 0.2)'
                : '0 1px 2px rgba(179, 192, 255, 0.22)',
            '&:hover': {
              backgroundColor: theme.palette.mode === 'light' ? '#4f5fb1' : '#b8c6ff',
              boxShadow:
                theme.palette.mode === 'light'
                  ? '0 2px 6px rgba(92, 107, 192, 0.3), 0 8px 16px rgba(92, 107, 192, 0.24)'
                  : '0 1px 3px rgba(179, 192, 255, 0.28)',
              transform: 'translateY(-1px)',
            },
          }),
          outlinedSecondary: ({ theme }) => ({
            borderColor:
              theme.palette.mode === 'light'
                ? alpha(SECONDARY_LIGHT, 0.44)
                : alpha(SECONDARY_DARK, 0.48),
            color: theme.palette.mode === 'light' ? '#4f5fb1' : '#d5dcff',
            '&:hover': {
              borderColor: theme.palette.mode === 'light' ? SECONDARY_LIGHT : '#c7d0ff',
              backgroundColor:
                theme.palette.mode === 'light'
                  ? alpha(SECONDARY_LIGHT, 0.08)
                  : alpha(SECONDARY_DARK, 0.14),
            },
          }),
          textSecondary: ({ theme }) => ({
            color: theme.palette.mode === 'light' ? '#4f5fb1' : '#d5dcff',
            '&:hover': {
              backgroundColor:
                theme.palette.mode === 'light'
                  ? alpha(SECONDARY_LIGHT, 0.08)
                  : alpha(SECONDARY_DARK, 0.14),
            },
          }),
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: Number(theme.shape.borderRadius),
            [theme.breakpoints.down('md')]: {
              padding: theme.spacing(0.5),
            },
          }),
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none' },
          outlined: ({ theme }) => ({
            borderColor: theme.palette.divider,
            boxShadow: 'var(--shadow-sm)',
          }),
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0, variant: 'outlined' },
        styleOverrides: {
          root: ({ theme }) => ({
            borderColor: theme.palette.divider,
            boxShadow: 'var(--shadow-sm)',
            backgroundImage: 'none',
          }),
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: ({ theme }) => ({
            borderRadius: 'var(--modal-border-radius)',
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: 'var(--modal-shadow)',
            backgroundImage: 'none',
          }),
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: ({ theme }) => ({
            fontSize: '1.125rem',
            fontWeight: 600,
            paddingBottom: theme.spacing(1),
          }),
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: ({ theme }) => ({ borderColor: theme.palette.divider }),
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: ({ theme }) => ({ borderColor: theme.palette.divider }),
          head: { fontWeight: 600, color: 'text.primary' },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { textTransform: 'none', fontWeight: 500, minHeight: 44 },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600 },
        },
      },
      MuiCheckbox: {
        defaultProps: { size: 'small' },
        styleOverrides: {
          root: { p: 0.5 },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { marginLeft: -0.5 },
        },
      },
      MuiAppBar: {
        defaultProps: {
          elevation: 0,
          color: 'inherit',
        },
        styleOverrides: {
          root: ({ theme }) => ({
            borderBottom: `1px solid ${theme.palette.divider}`,
            backgroundImage: 'none',
            backgroundColor: theme.palette.background.paper,
          }),
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: ({ theme }) => ({
            borderRight: `1px solid ${theme.palette.divider}`,
            backgroundImage: 'none',
            backgroundColor: theme.palette.background.paper,
          }),
        },
      },
      MuiToolbar: {
        styleOverrides: {
          root: {
            minHeight: 56,
            '@media (min-width:600px)': {
              minHeight: 64,
            },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: Number(theme.shape.borderRadius),
            marginLeft: theme.spacing(1),
            marginRight: theme.spacing(1),
            paddingLeft: theme.spacing(1.5),
            paddingRight: theme.spacing(1.5),
            '&.Mui-selected': {
              backgroundColor: alpha(
                theme.palette.primary.main,
                theme.palette.mode === 'light' ? 0.12 : 0.24
              ),
              '&:hover': {
                backgroundColor: alpha(
                  theme.palette.primary.main,
                  theme.palette.mode === 'light' ? 0.16 : 0.32
                ),
              },
            },
          }),
        },
      },
      MuiListItemIcon: {
        styleOverrides: {
          root: {
            minWidth: 40,
            color: 'inherit',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) =>
            theme.palette.mode === 'light'
              ? {
                  borderRadius: CONTROL_BORDER_RADIUS,
                  backgroundColor: LIGHT_INPUT_SURFACE,
                  transition: theme.transitions.create(['border-color', 'box-shadow'], {
                    duration: theme.transitions.duration.shorter,
                  }),
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: LIGHT_INPUT_BORDER_HOVER,
                  },
                }
              : { borderRadius: CONTROL_BORDER_RADIUS },
          notchedOutline: ({ theme }) =>
            theme.palette.mode === 'light'
              ? { borderColor: LIGHT_INPUT_BORDER, borderWidth: 'var(--input-border-width)' }
              : { borderWidth: 'var(--input-border-width)' },
        },
      },
      MuiInputBase: {
        styleOverrides: {
          root: ({ theme }) =>
            theme.palette.mode === 'light'
              ? {
                  '&.MuiInputBase-sizeSmall:not(.MuiInputBase-multiline)': {
                    minHeight: CONTROL_HEIGHT_PX,
                    [theme.breakpoints.down('md')]: {
                      minHeight: MOBILE_CONTROL_HEIGHT_PX,
                    },
                  },
                  '&.MuiInputBase-sizeMedium:not(.MuiInputBase-multiline)': {
                    minHeight: CONTROL_HEIGHT_PX,
                    [theme.breakpoints.down('md')]: {
                      minHeight: MOBILE_CONTROL_HEIGHT_PX,
                    },
                  },
                  '&.Mui-disabled': {
                    backgroundColor: alpha(LIGHT_INPUT_SURFACE, 0.65),
                  },
                }
              : {
                  '&.MuiInputBase-sizeSmall:not(.MuiInputBase-multiline)': {
                    minHeight: CONTROL_HEIGHT_PX,
                    [theme.breakpoints.down('md')]: {
                      minHeight: MOBILE_CONTROL_HEIGHT_PX,
                    },
                  },
                  '&.MuiInputBase-sizeMedium:not(.MuiInputBase-multiline)': {
                    minHeight: CONTROL_HEIGHT_PX,
                    [theme.breakpoints.down('md')]: {
                      minHeight: MOBILE_CONTROL_HEIGHT_PX,
                    },
                  },
                },
        },
      },
    },
  });
