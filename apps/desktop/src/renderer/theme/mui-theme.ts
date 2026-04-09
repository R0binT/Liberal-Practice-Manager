import { createTheme } from '@mui/material/styles';

const PRIMARY_LIGHT = '#3498db';
const PRIMARY_DARK_MODE = '#00a3c4';

/**
 * MUI theme aligned with `design-system.css` and `.dark-mode` overrides in `settings.css`.
 */
export const createAppTheme = (mode: 'light' | 'dark') =>
  createTheme({
    palette: {
      mode,
      primary: { main: mode === 'dark' ? PRIMARY_DARK_MODE : PRIMARY_LIGHT },
      secondary: { main: '#95a5a6' },
      error: { main: '#e74c3c' },
      success: { main: '#27ae60' },
      warning: { main: '#f39c12' },
      info: { main: '#3498db' },
      background:
        mode === 'light'
          ? { default: '#f5f5f5', paper: '#ffffff' }
          : { default: '#121212', paper: '#1a1a1a' },
      text:
        mode === 'light'
          ? { primary: '#2c3e50', secondary: '#7f8c8d' }
          : { primary: '#e0e0e0', secondary: '#b0b0b0' },
      divider: mode === 'light' ? '#e0e0e0' : '#333333',
    },
    typography: {
      fontFamily: [
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Roboto',
        'Helvetica',
        'Arial',
        'sans-serif',
      ].join(','),
      fontSize: 15,
    },
    shape: { borderRadius: 8 },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
      },
    },
  });
