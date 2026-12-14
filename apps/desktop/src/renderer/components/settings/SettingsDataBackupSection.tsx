import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  exportAppData,
  exportEncryptedAppData,
  importEncryptedAppData,
} from '@/application-client/data-client';
import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import { useNotificationContext } from '../../contexts/NotificationContext';

interface SettingsDataBackupSectionProps {
  readonly onImportSuccess?: () => void;
  readonly onImportClick: () => void;
}

export const SettingsDataBackupSection: React.FC<SettingsDataBackupSectionProps> = ({
  onImportSuccess,
  onImportClick,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [exportPassword, setExportPassword] = useState('');
  const [exportPasswordConfirm, setExportPasswordConfirm] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [isEncryptedBusy, setIsEncryptedBusy] = useState(false);

  const handleExport = async () => {
    try {
      const result = await exportAppData();
      if (result.cancelled) {
        return;
      }
      if (result.success && result.path) {
        showSuccess(t('settings.data.exportSuccess', { path: result.path }), result.path);
      } else {
        showError(
          t('settings.data.exportError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      showError(t('settings.data.exportError', { error: t('settings.import.unknownError') }));
    }
  };

  const handleEncryptedExport = async () => {
    if (exportPassword.length === 0) {
      showError(t('settings.data.encrypted.passwordRequired'));
      return;
    }
    if (exportPassword !== exportPasswordConfirm) {
      showError(t('settings.data.encrypted.passwordMismatch'));
      return;
    }
    setIsEncryptedBusy(true);
    try {
      const result = await exportEncryptedAppData(exportPassword);
      if (result.cancelled) {
        return;
      }
      if (result.success && result.path) {
        showSuccess(t('settings.data.exportSuccess', { path: result.path }), result.path);
        setExportPassword('');
        setExportPasswordConfirm('');
      } else {
        showError(
          t('settings.data.encrypted.exportError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error exporting encrypted backup:', error);
      showError(
        t('settings.data.encrypted.exportError', { error: t('settings.import.unknownError') })
      );
    } finally {
      setIsEncryptedBusy(false);
    }
  };

  const handleEncryptedImport = async () => {
    if (importPassword.length === 0) {
      showError(t('settings.data.encrypted.passwordRequired'));
      return;
    }
    setIsEncryptedBusy(true);
    try {
      const result = await importEncryptedAppData(importPassword);
      if (result.cancelled) {
        return;
      }
      if (result.success) {
        showSuccess(t('settings.data.importSuccess'));
        setImportPassword('');
        onImportSuccess?.();
      } else {
        const errorKey =
          result.error === 'LPM_BACKUP_PASSWORD_INVALID'
            ? t('settings.data.encrypted.wrongPassword')
            : result.error === 'LPM_BACKUP_INVALID_FORMAT'
              ? t('settings.data.encrypted.invalidFile')
              : result.error || t('settings.import.unknownError');
        showError(t('settings.data.encrypted.importError', { error: errorKey }));
      }
    } catch (error) {
      console.error('Error importing encrypted backup:', error);
      showError(
        t('settings.data.encrypted.importError', { error: t('settings.import.unknownError') })
      );
    } finally {
      setIsEncryptedBusy(false);
    }
  };

  return (
    <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
      <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
        {t('settings.data.title')}
      </Typography>
      <Typography component="p" sx={layoutSx.settingsDescription}>
        {t('settings.data.description')}
      </Typography>
      <Alert severity="warning" sx={{ mt: 2 }} role="status">
        {t('settings.data.exportPlaintextWarning')}
      </Alert>
      <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 2 }]}>
        <Button
          type="button"
          variant="outlined"
          color="secondary"
          onClick={() => void handleExport()}
        >
          📥 {t('settings.data.export')}
        </Button>
        <Button type="button" variant="outlined" color="secondary" onClick={onImportClick}>
          📤 {t('settings.data.import')}
        </Button>
      </Box>

      <Box
        sx={{
          mt: 4,
          pt: 2,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography component="h4" sx={{ mb: 1 }}>
          {t('settings.data.encrypted.title')}
        </Typography>
        <Typography component="p" sx={{ ...layoutSx.settingsDescription, mb: 2 }}>
          {t('settings.data.encrypted.description')}
        </Typography>
        <Box sx={{ display: 'grid', gap: 1.5, maxWidth: 420 }}>
          <TextField
            type="password"
            label={t('settings.data.encrypted.exportPassword')}
            value={exportPassword}
            onChange={event => setExportPassword(event.target.value)}
            size="small"
            autoComplete="new-password"
          />
          <TextField
            type="password"
            label={t('settings.data.encrypted.exportPasswordConfirm')}
            value={exportPasswordConfirm}
            onChange={event => setExportPasswordConfirm(event.target.value)}
            size="small"
            autoComplete="new-password"
          />
          <Box sx={pageLayoutSx.filterControlsToolbar}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              disabled={isEncryptedBusy}
              onClick={() => void handleEncryptedExport()}
            >
              {t('settings.data.encrypted.export')}
            </Button>
          </Box>
          <TextField
            type="password"
            label={t('settings.data.encrypted.importPassword')}
            value={importPassword}
            onChange={event => setImportPassword(event.target.value)}
            size="small"
            autoComplete="current-password"
          />
          <Box sx={pageLayoutSx.filterControlsToolbar}>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              disabled={isEncryptedBusy}
              onClick={() => void handleEncryptedImport()}
            >
              {t('settings.data.encrypted.import')}
            </Button>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};
