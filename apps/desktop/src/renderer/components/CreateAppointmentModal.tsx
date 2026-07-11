import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';

import type { BillingSession, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Modal, FormSelect, FormTextarea, DateTimePicker } from './shared';

interface CreateAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (appointment: Omit<BillingSession, 'id' | 'createdAt'>) => void;
  /**
   * Optional list of patients for a selectable patient field
   * (used on the global Appointments page).
   */
  patients?: Patient[];
  /**
   * Optional default patient when creating from a specific patient page.
   */
  defaultPatientId?: number;
  defaultPatientName?: string;
}

const CreateAppointmentModal: React.FC<CreateAppointmentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  patients,
  defaultPatientId,
  defaultPatientName,
}) => {
  const { t } = useTranslation();
  const { showError } = useNotificationContext();
  const [formData, setFormData] = useState({
    patientId: '',
    datetime: new Date().toISOString().slice(0, 16), // YYYY-MM-DDTHH:MM format for datetime-local
    duration: '60', // Default duration: 60 minutes
    price: '60', // Default price: 60 euros
    notes: '',
  });

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      setFormData({
        patientId: defaultPatientId ? String(defaultPatientId) : '',
        datetime: now.toISOString(), // ISO datetime string
        duration: '60', // Default duration: 60 minutes
        price: '60', // Default price: 60 euros
        notes: '',
      });
    }
  }, [isOpen, defaultPatientId]);

  if (!isOpen) {
    return null;
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const effectivePatientId =
      formData.patientId || (defaultPatientId ? String(defaultPatientId) : '');

    if (!effectivePatientId) {
      // When used from the global appointments page, a patient must be selected.
      showError(t('appointments.selectPatientError'));
      return;
    }

    const parsedPatientId = parseInt(effectivePatientId, 10);
    if (!Number.isFinite(parsedPatientId) || parsedPatientId <= 0) {
      showError(t('appointments.selectPatientError'));
      return;
    }

    // formData.datetime is already in ISO format from DateTimePicker
    const isoDateTime = formData.datetime;

    const appointmentData: Omit<BillingSession, 'id' | 'createdAt'> = {
      patientId: parsedPatientId,
      date: isoDateTime,
      duration: parseInt(formData.duration, 10),
      price: parseFloat(formData.price),
      notes: formData.notes || undefined,
      // Default: paid with cash
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      paidAt: new Date().toISOString(),
    };

    onSave(appointmentData);
  };

  const patientOptions =
    patients && patients.length > 0
      ? patients
          .filter(
            (patient): patient is Patient & { id: number } =>
              typeof patient.id === 'number' && Number.isFinite(patient.id)
          )
          .map(patient => ({
            value: patient.id,
            label: `${patient.firstName} ${patient.lastName}`.trim() || `#${patient.id}`,
          }))
      : [];

  const footer = (
    <>
      <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" form="create-appointment-form" variant="contained" color="primary">
        {t('common.save')}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('appointments.newAppointment')}
      footer={footer}
    >
      <Box
        component="form"
        id="create-appointment-form"
        onSubmit={handleSubmit}
        sx={layoutSx.modalInlineForm}
      >
        {patients && patients.length > 0 && !defaultPatientId ? (
          <FormSelect
            name="patientId"
            label={t('common.patient')}
            required
            options={patientOptions}
            placeholder={t('common.selectPatient')}
            value={formData.patientId}
            onChange={handleChange}
          />
        ) : (
          defaultPatientId &&
          defaultPatientName && (
            <Box sx={layoutSx.formGroup}>
              <label>{t('common.patient')}</label>
              <div>{defaultPatientName}</div>
            </Box>
          )
        )}

        <Box sx={layoutSx.formRow}>
          <DateTimePicker
            id="appointment-datetime"
            name="datetime"
            label={t('common.dateTime')}
            required
            value={formData.datetime}
            onChange={handleChange}
          />
          <Box sx={layoutSx.formGroup}>
            <TextField
              type="number"
              name="duration"
              label={t('common.duration')}
              required
              value={formData.duration}
              onChange={handleChange}
              inputProps={{ min: 1 }}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        </Box>
        <Box sx={layoutSx.formGroup}>
          <TextField
            type="number"
            name="price"
            label={t('common.price')}
            required
            value={formData.price}
            onChange={handleChange}
            inputProps={{ min: 0, step: 0.01 }}
            fullWidth
            variant="outlined"
            margin="none"
          />
        </Box>
        <FormTextarea
          name="notes"
          label={t('common.notes')}
          rows={4}
          value={formData.notes}
          onChange={handleChange}
        />
      </Box>
    </Modal>
  );
};

export default CreateAppointmentModal;
