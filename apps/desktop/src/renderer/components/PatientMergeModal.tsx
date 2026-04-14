import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { Patient } from '../../shared/types';

import { Modal } from './shared';

interface PatientMergeModalProps {
  isOpen: boolean;
  importedPatient: Patient;
  existingPatient: Patient;
  onConfirm: () => void;
  onCancel: () => void;
}

const PatientMergeModal: React.FC<PatientMergeModalProps> = ({
  isOpen,
  importedPatient,
  existingPatient,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();

  if (!isOpen) {
    return null;
  }

  const formatField = (value: string | undefined) => value || '-';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={t('import.mergePatient.title')}
      footer={
        <>
          <Button type="button" variant="outlined" color="secondary" onClick={onCancel}>
            {t('common.no')}
          </Button>
          <Button type="button" variant="contained" color="primary" onClick={onConfirm}>
            {t('common.yes')}
          </Button>
        </>
      }
    >
      <Box sx={{ mb: 2 }}>
        <Typography component="p" variant="body2">
          {t('import.mergePatient.message')}
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
          mb: 2,
        }}
      >
        <Box>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
            {t('import.mergePatient.importedPatient')}
          </Typography>
          <Box
            sx={{
              p: 1.5,
              bgcolor: 'action.hover',
              borderRadius: 1,
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
              <strong>{t('common.name')}:</strong> {importedPatient.firstName}{' '}
              {importedPatient.lastName}
            </Typography>
            {importedPatient.email && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.email')}:</strong> {formatField(importedPatient.email)}
              </Typography>
            )}
            {importedPatient.phone && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.phone')}:</strong> {formatField(importedPatient.phone)}
              </Typography>
            )}
            {importedPatient.dateOfBirth && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.dateOfBirth')}:</strong>{' '}
                {formatField(importedPatient.dateOfBirth)}
              </Typography>
            )}
            {importedPatient.address && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.address')}:</strong> {formatField(importedPatient.address)}
              </Typography>
            )}
            {importedPatient.city && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.city')}:</strong> {formatField(importedPatient.city)}
              </Typography>
            )}
            {importedPatient.postalCode && (
              <Typography variant="body2" component="div">
                <strong>{t('patients.postalCode')}:</strong>{' '}
                {formatField(importedPatient.postalCode)}
              </Typography>
            )}
          </Box>
        </Box>

        <Box>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
            {t('import.mergePatient.existingPatient')}
          </Typography>
          <Box
            sx={{
              p: 1.5,
              bgcolor: 'action.hover',
              borderRadius: 1,
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
              <strong>{t('common.name')}:</strong> {existingPatient.firstName}{' '}
              {existingPatient.lastName}
            </Typography>
            {existingPatient.email && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.email')}:</strong> {formatField(existingPatient.email)}
              </Typography>
            )}
            {existingPatient.phone && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.phone')}:</strong> {formatField(existingPatient.phone)}
              </Typography>
            )}
            {existingPatient.dateOfBirth && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.dateOfBirth')}:</strong>{' '}
                {formatField(existingPatient.dateOfBirth)}
              </Typography>
            )}
            {existingPatient.address && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.address')}:</strong> {formatField(existingPatient.address)}
              </Typography>
            )}
            {existingPatient.city && (
              <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
                <strong>{t('patients.city')}:</strong> {formatField(existingPatient.city)}
              </Typography>
            )}
            {existingPatient.postalCode && (
              <Typography variant="body2" component="div">
                <strong>{t('patients.postalCode')}:</strong>{' '}
                {formatField(existingPatient.postalCode)}
              </Typography>
            )}
          </Box>
        </Box>
      </Box>

      <Box
        sx={{
          p: 1.5,
          bgcolor: 'var(--info-bg)',
          borderRadius: 1,
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="body2">{t('import.mergePatient.confirmation')}</Typography>
      </Box>
    </Modal>
  );
};

export default PatientMergeModal;
