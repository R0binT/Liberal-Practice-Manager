import { CssBaseline, ThemeProvider } from '@mui/material';
import React, { useEffect, useMemo, useState } from 'react';

import { createAppTheme } from './mui-theme';

const getInitialMode = (): 'light' | 'dark' =>
  typeof localStorage !== 'undefined' && localStorage.getItem('dark-mode') === 'true'
    ? 'dark'
    : 'light';

export const MuiThemeProvider: React.FC<{ readonly children: React.ReactNode }> = ({
  children,
}) => {
  const [mode, setMode] = useState<'light' | 'dark'>(getInitialMode);

  useEffect(() => {
    const handleDarkModeChanged = (event: Event): void => {
      const customEvent = event as CustomEvent<{ enabled: boolean }>;
      setMode(customEvent.detail.enabled ? 'dark' : 'light');
    };
    window.addEventListener('dark-mode-changed', handleDarkModeChanged);
    return () => {
      window.removeEventListener('dark-mode-changed', handleDarkModeChanged);
    };
  }, []);

  const theme = useMemo(() => createAppTheme(mode), [mode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme={false} />
      {children}
    </ThemeProvider>
  );
};
