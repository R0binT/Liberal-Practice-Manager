import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { lazy } from 'react';

import i18n from '@/i18n/config';

const LazyImportErrorFallback: React.FC = () => (
  <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'background.default' }}>
    <Typography color="text.secondary">{i18n.t('common.errorLoadingComponent')}</Typography>
    <Button
      type="button"
      variant="contained"
      color="primary"
      sx={{ mt: 2 }}
      onClick={() => window.location.reload()}
    >
      {i18n.t('common.reload')}
    </Button>
  </Box>
);

/**
 * Wraps React.lazy so failed dynamic imports show a recoverable fallback (Electron/file protocol).
 */
export function lazyView<P extends object = object>(
  importFn: () => Promise<{ default: React.ComponentType<P> }>
): React.LazyExoticComponent<React.ComponentType<P>> {
  return lazy(async () => {
    try {
      return await importFn();
    } catch (error: unknown) {
      console.error('Failed to load component:', error);
      return { default: LazyImportErrorFallback as React.ComponentType<P> };
    }
  });
}
