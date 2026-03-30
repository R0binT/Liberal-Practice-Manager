import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';

import type { Patient } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Modal, FormTextarea, DatePicker, ConsentCheckbox } from './shared';

interface PatientFormViewProps {
  patientId: number | null;
  isOpen: boolean;
  onSave: () => void;
  onClose: () => void;
}

const PatientFormView: React.FC<PatientFormViewProps> = ({
  patientId,
  isOpen,
  onSave,
  onClose,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [formData, setFormData] = useState<Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>>({
    firstName: '',
    lastName: '',
    dateOfBirth: undefined,
    address: '',
    city: '',
    postalCode: '',
    phone: '',
    email: '',
    socialSecurityNumber: '',
    notes: '',
    consentGivenAt: undefined,
  });
  const [consentChecked, setConsentChecked] = useState(false);

  const loadPatient = async () => {
    if (!patientId) return;
    try {
      const patient = await window.electronAPI.patients.getById(patientId);
      if (patient) {
        setFormData({
          firstName: patient.firstName || '',
          lastName: patient.lastName || '',
          dateOfBirth: patient.dateOfBirth,
          address: patient.address || '',
          city: patient.city || '',
          postalCode: patient.postalCode || '',
          phone: patient.phone || '',
          email: patient.email || '',
          socialSecurityNumber: patient.socialSecurityNumber || '',
          notes: patient.notes || '',
          consentGivenAt: patient.consentGivenAt,
        });
        setConsentChecked(!!patient.consentGivenAt);
      }
    } catch (error) {
      console.error('Error loading patient:', error);
      showError(t('patients.loadError'));
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (patientId) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: load patient when opening for edit
        loadPatient();
      } else {
        // Reset form for new patient
        // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: reset form when opening for new patient
        setFormData({
          firstName: '',
          lastName: '',
          dateOfBirth: undefined,
          address: '',
          city: '',
          postalCode: '',
          phone: '',
          email: '',
          socialSecurityNumber: '',
          notes: '',
          consentGivenAt: undefined,
        });
        setConsentChecked(false);
      }
    }
  }, [isOpen, patientId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    // Keep empty strings as empty strings for text inputs to avoid React warnings
    // Only dateOfBirth can be undefined (it's a date field)
    setFormData(prev => ({
      ...prev,
      [name]: name === 'dateOfBirth' ? (value === '' ? undefined : value) : value,
    }));
  };

  const handleConsentChange = (checked: boolean) => {
    setConsentChecked(checked);
    if (checked && !formData.consentGivenAt) {
      setFormData(prev => ({ ...prev, consentGivenAt: new Date().toISOString() }));
    } else if (!checked) {
      setFormData(prev => ({ ...prev, consentGivenAt: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Require consent for new patients
    if (!patientId && !consentChecked) {
      showError(t('gdpr.consent.required'));
      return;
    }

    try {
      // Convert empty strings to undefined for optional fields (except firstName and lastName which are required)
      const dataToSave = {
        ...formData,
        dateOfBirth: formData.dateOfBirth || undefined,
        address: formData.address || undefined,
        city: formData.city || undefined,
        postalCode: formData.postalCode || undefined,
        phone: formData.phone || undefined,
        email: formData.email || undefined,
        socialSecurityNumber: formData.socialSecurityNumber || undefined,
        notes: formData.notes || undefined,
        consentGivenAt: consentChecked
          ? formData.consentGivenAt || new Date().toISOString()
          : undefined,
      };

      if (patientId) {
        await window.electronAPI.patients.update(patientId, dataToSave);
        showSuccess(t('patients.saveSuccess'));
      } else {
        await window.electronAPI.patients.create(dataToSave);
        showSuccess(t('patients.createSuccess'));
      }
      onSave();
      onClose();
    } catch (error) {
      console.error('Error saving patient:', error);
      showError(t('patients.saveError'));
    }
  };

  if (!isOpen) {
    return null;
  }

  const footer = (
    <>
      <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" form="patient-form" variant="contained" color="primary">
        {t('common.save')}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={patientId ? t('patients.editPatient') : t('patients.newPatient')}
      footer={footer}
      maxWidth="800px"
    >
      <Box component="form" id="patient-form" onSubmit={handleSubmit} sx={layoutSx.modalInlineForm}>
        <Box sx={layoutSx.formRow}>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="text"
              name="firstName"
              label={t('patients.firstName')}
              required
              value={formData.firstName}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="text"
              name="lastName"
              label={t('patients.lastName')}
              required
              value={formData.lastName}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        </Box>
        <Box sx={layoutSx.formRow}>
          <DatePicker
            id="dateOfBirth"
            name="dateOfBirth"
            label={t('patients.dateOfBirth')}
            value={formData.dateOfBirth || ''}
            onChange={handleChange}
          />
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="text"
              name="socialSecurityNumber"
              label={t('patients.socialSecurityNumber')}
              value={formData.socialSecurityNumber}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        </Box>
        <Box sx={layoutSx.formGroup}>
          <TextField
            type="text"
            name="address"
            label={t('patients.address')}
            value={formData.address}
            onChange={handleChange}
            fullWidth
            variant="outlined"
            margin="none"
          />
        </Box>
        <Box sx={layoutSx.formRow}>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="text"
              name="postalCode"
              label={t('patients.postalCode')}
              value={formData.postalCode}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="text"
              name="city"
              label={t('patients.city')}
              value={formData.city}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        </Box>
        <Box sx={layoutSx.formRow}>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="tel"
              name="phone"
              label={t('patients.phone')}
              value={formData.phone}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="email"
              name="email"
              label={t('patients.email')}
              value={formData.email}
              onChange={handleChange}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        </Box>
        <FormTextarea
          name="notes"
          label={t('patients.notes')}
          rows={4}
          value={formData.notes}
          onChange={handleChange}
        />
        <ConsentCheckbox
          checked={consentChecked}
          onChange={handleConsentChange}
          consentDate={formData.consentGivenAt}
        />
      </Box>
    </Modal>
  );
};

export default PatientFormView;
