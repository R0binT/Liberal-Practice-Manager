import Button from '@mui/material/Button';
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
      <div style={{ marginBottom: '1rem' }}>
        <p>{t('import.mergePatient.message')}</p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '1rem',
          marginBottom: '1rem',
        }}
      >
        <div>
          <h4 style={{ marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 'bold' }}>
            {t('import.mergePatient.importedPatient')}
          </h4>
          <div
            style={{
              padding: '0.75rem',
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ marginBottom: '0.5rem' }}>
              <strong>{t('common.name')}:</strong> {importedPatient.firstName}{' '}
              {importedPatient.lastName}
            </div>
            {importedPatient.email && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.email')}:</strong> {formatField(importedPatient.email)}
              </div>
            )}
            {importedPatient.phone && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.phone')}:</strong> {formatField(importedPatient.phone)}
              </div>
            )}
            {importedPatient.dateOfBirth && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.dateOfBirth')}:</strong>{' '}
                {formatField(importedPatient.dateOfBirth)}
              </div>
            )}
            {importedPatient.address && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.address')}:</strong> {formatField(importedPatient.address)}
              </div>
            )}
            {importedPatient.city && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.city')}:</strong> {formatField(importedPatient.city)}
              </div>
            )}
            {importedPatient.postalCode && (
              <div>
                <strong>{t('patients.postalCode')}:</strong>{' '}
                {formatField(importedPatient.postalCode)}
              </div>
            )}
          </div>
        </div>

        <div>
          <h4 style={{ marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 'bold' }}>
            {t('import.mergePatient.existingPatient')}
          </h4>
          <div
            style={{
              padding: '0.75rem',
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ marginBottom: '0.5rem' }}>
              <strong>{t('common.name')}:</strong> {existingPatient.firstName}{' '}
              {existingPatient.lastName}
            </div>
            {existingPatient.email && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.email')}:</strong> {formatField(existingPatient.email)}
              </div>
            )}
            {existingPatient.phone && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.phone')}:</strong> {formatField(existingPatient.phone)}
              </div>
            )}
            {existingPatient.dateOfBirth && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.dateOfBirth')}:</strong>{' '}
                {formatField(existingPatient.dateOfBirth)}
              </div>
            )}
            {existingPatient.address && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.address')}:</strong> {formatField(existingPatient.address)}
              </div>
            )}
            {existingPatient.city && (
              <div style={{ marginBottom: '0.5rem' }}>
                <strong>{t('patients.city')}:</strong> {formatField(existingPatient.city)}
              </div>
            )}
            {existingPatient.postalCode && (
              <div>
                <strong>{t('patients.postalCode')}:</strong>{' '}
                {formatField(existingPatient.postalCode)}
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        style={{
          padding: '0.75rem',
          backgroundColor: 'var(--info-bg)',
          borderRadius: 'var(--radius-sm)',
          fontSize: '0.9rem',
        }}
      >
        {t('import.mergePatient.confirmation')}
      </div>
    </Modal>
  );
};

export default PatientMergeModal;
