import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router-dom';

import {
  getAuthStatus,
  subscribeAuthStatusChanged,
  type AuthStatus,
} from '@/application-client/auth-client';
import { setAuthRefreshImpl } from '@/lib/auth-refresh-bridge';
import { applyDarkModeToDocument } from '@/lib/dark-mode-dom';
import { layoutSx } from '@/lib/layout-sx';

import AuthView from './components/AuthView';
import { NotificationContainer } from './components/Notification';
import { NotificationContext } from './contexts/NotificationContext';
import { useNotification } from './hooks/useNotification';
import { appRouter } from './routes/app-router';
import './styles/index.css';

function App() {
  const { t, i18n: i18nInstance } = useTranslation();
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const { notifications, removeNotification, showNotification, showSuccess, showError, showInfo } =
    useNotification();

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
    } catch (error) {
      console.error('Failed to read auth status:', error);
      setAuthStatus('uninitialized');
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await refreshAuthStatus();
    };
    void run();
  }, [refreshAuthStatus]);

  useEffect(() => {
    setAuthRefreshImpl(refreshAuthStatus);
    return () => {
      setAuthRefreshImpl(null);
    };
  }, [refreshAuthStatus]);

  useEffect(() => {
    const cleanup = subscribeAuthStatusChanged(status => {
      if (status === 'uninitialized' || status === 'locked' || status === 'unlocked') {
        setAuthStatus(status);
      }
    });
    return cleanup;
  }, []);

  useEffect(() => {
    const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
    applyDarkModeToDocument(savedDarkMode);
    const savedLanguage = localStorage.getItem('app-language') || 'fr';
    if (savedLanguage && i18nInstance.language !== savedLanguage) {
      i18nInstance.changeLanguage(savedLanguage);
    }
  }, [i18nInstance]);

  return (
    <NotificationContext.Provider value={{ showNotification, showSuccess, showError, showInfo }}>
      {authStatus === null ? (
        <Box sx={layoutSx.authMain} role="status" aria-live="polite">
          <Box sx={layoutSx.authShell}>
            <Typography sx={layoutSx.authLoadingRow}>{t('common.loading')}</Typography>
          </Box>
        </Box>
      ) : authStatus !== 'unlocked' ? (
        <AuthView authStatus={authStatus} onAuthStatusChange={refreshAuthStatus} />
      ) : (
        <RouterProvider router={appRouter} />
      )}
      <NotificationContainer notifications={notifications} onClose={removeNotification} />
    </NotificationContext.Provider>
  );
}

export default App;
