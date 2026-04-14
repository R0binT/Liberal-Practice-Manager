import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';

import { useAppShell } from '@/contexts/AppShellContext';
import { canAccessView } from '@/lib/commercial-access';

import { ViewName } from '../../shared/types/common';

import { pathForView, pathToView } from './path-utils';

const CommercialLockedPanel: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { commercialAccess } = useAppShell();
  const settingsPath = pathForView(ViewName.SETTINGS);
  const canOpenSettings = canAccessView(commercialAccess, ViewName.SETTINGS);
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>
        {t('commercialAccess.lockedTitle')}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 1 }}>
        {t('commercialAccess.lockedDescription')}
      </Typography>
      <Button
        type="button"
        variant="contained"
        sx={{ mt: 2 }}
        onClick={() => navigate(canOpenSettings ? settingsPath : pathForView(ViewName.PATIENTS))}
      >
        {t('commercialAccess.openSettings')}
      </Button>
    </Box>
  );
};

/**
 * Redirects to patients when the current route is not entitled; shows a brief fallback UI.
 */
export const CommercialAccessOutlet: React.FC = () => {
  const { commercialAccess } = useAppShell();
  const location = useLocation();
  const navigate = useNavigate();
  const view = pathToView(location.pathname);
  const allowed = canAccessView(commercialAccess, view);
  useEffect(() => {
    if (!allowed) {
      navigate(pathForView(ViewName.PATIENTS), { replace: true });
    }
  }, [allowed, navigate, location.pathname]);
  if (!allowed) {
    return <CommercialLockedPanel />;
  }
  return <Outlet />;
};
