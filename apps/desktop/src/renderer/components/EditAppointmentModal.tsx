import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { getBillingSessionById, updateBillingSession } from '@/application-client/billing-client';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Modal, FormTextarea, DateTimePicker, DatePicker, FormSelect } from './shared';

export type AppointmentWithPatient = BillingSession & { patient?: Patient };

interface EditAppointmentFormData {
  datetime: string;
  duration: string;
  price: string;
  notes: string;
  paymentStatus: (typeof PaymentStatus)[keyof typeof PaymentStatus]; // union 'unpaid' | 'paid'
  paymentMethod: PaymentMethod | undefined;
  paidAt: string;
  cancelled: boolean;
  noShow: boolean;
}

const initialFormData: EditAppointmentFormData = {
  datetime: '',
  duration: '',
  price: '',
  notes: '',
  paymentStatus: PaymentStatus.UNPAID,
  paymentMethod: undefined,
  paidAt: '',
  cancelled: false,
  noShow: false,
};

interface EditAppointmentModalProps {
  appointment: AppointmentWithPatient | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedAppointment: BillingSession) => void;
  onViewPatient?: (patientId: number) => void;
}

const formatPatientDisplayName = (patient?: Patient): string =>
  `${patient?.firstName ?? ''} ${patient?.lastName ?? ''}`.trim();

const EditAppointmentModal: React.FC<EditAppointmentModalProps> = ({
  appointment,
  isOpen,
  onClose,
  onSave,
  onViewPatient,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [formData, setFormData] = useState<EditAppointmentFormData>(initialFormData);
  const [resolvedPatient, setResolvedPatient] = useState<Patient | undefined>(undefined);
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);

  useEffect(() => {
    if (appointment) {
      try {
        const appointmentDate = appointment.date ? new Date(appointment.date) : new Date();
        const paidAtDate = appointment.paidAt
          ? new Date(appointment.paidAt).toISOString().split('T')[0]
          : '';

        const isCancelled = appointment.cancelled === true;
        const isNoShow = appointment.noShow === true;
        const blocksPayment = isCancelled || isNoShow;
        setFormData({
          datetime: appointmentDate.toISOString().slice(0, 16), // YYYY-MM-DDTHH:MM format for datetime-local
          duration: (appointment.duration || 60).toString(),
          price: (appointment.price || 0).toString(),
          notes: appointment.notes || '',
          paymentStatus: blocksPayment
            ? PaymentStatus.UNPAID
            : appointment.paymentStatus || PaymentStatus.UNPAID,
          paymentMethod: blocksPayment ? undefined : appointment.paymentMethod || undefined,
          paidAt: blocksPayment ? '' : paidAtDate,
          cancelled: isCancelled,
          noShow: isNoShow,
        });
      } catch (error) {
        console.error('Error initializing form data:', error);
      }
    }
  }, [appointment]);

  useEffect(() => {
    if (!isOpen || !appointment?.id) {
      setResolvedPatient(undefined);
      setIsLoadingPatient(false);
      return;
    }

    const inlinePatient = appointment.patient;
    if (inlinePatient && formatPatientDisplayName(inlinePatient).length > 0) {
      setResolvedPatient(inlinePatient);
      setIsLoadingPatient(false);
      return;
    }

    let cancelled = false;
    setIsLoadingPatient(true);
    const loadPatient = async (): Promise<void> => {
      try {
        const fullSession = await getBillingSessionById(appointment.id!);
        if (cancelled) {
          return;
        }
        setResolvedPatient(fullSession?.patient ?? inlinePatient);
      } catch (error) {
        console.error('Error loading appointment patient:', error);
        if (!cancelled) {
          setResolvedPatient(inlinePatient);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingPatient(false);
        }
      }
    };
    void loadPatient();
    return () => {
      cancelled = true;
    };
  }, [isOpen, appointment?.id, appointment?.patient]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    const target = e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

    if (target.type === 'checkbox') {
      const checked = (target as HTMLInputElement).checked;
      setFormData(prev => ({
        ...prev,
        [name]: checked,
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointment?.id) return;

    try {
      // formData.datetime is already in ISO format from DateTimePicker
      const isoDateTime = formData.datetime;

      const blocksPayment = formData.cancelled || formData.noShow;
      const paymentStatus = blocksPayment ? PaymentStatus.UNPAID : formData.paymentStatus;
      const isPaid = !blocksPayment && paymentStatus === PaymentStatus.PAID;
      const updateData: Partial<BillingSession> = {
        date: isoDateTime,
        duration: parseInt(formData.duration, 10),
        price: parseFloat(formData.price),
        notes: formData.notes || undefined,
        cancelled: formData.cancelled,
        noShow: formData.noShow,
        paymentStatus,
        paymentMethod: isPaid && formData.paymentMethod ? formData.paymentMethod : undefined,
        paidAt:
          isPaid && formData.paidAt
            ? new Date(formData.paidAt + 'T00:00:00').toISOString()
            : undefined,
      };

      const updated = await updateBillingSession(appointment.id, updateData);
      onSave(updated);
      showSuccess(t('appointments.updateSuccess'));
      onClose();
    } catch (error) {
      console.error('Error updating appointment:', error);
      showError(t('appointments.updateError'));
    }
  };

  if (!isOpen || !appointment || !appointment.id) {
    return null;
  }

  const footer = (
    <>
      <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" form="edit-appointment-form" variant="contained" color="primary">
        {t('common.save')}
      </Button>
    </>
  );

  const patientId = resolvedPatient?.id ?? appointment.patientId;
  const patientDisplayName = formatPatientDisplayName(resolvedPatient);
  const canViewPatient = onViewPatient != null && patientId != null;
  const showPatientSection = patientId != null || isLoadingPatient || patientDisplayName.length > 0;

  const handleViewPatient = (): void => {
    if (!canViewPatient || patientId == null) {
      return;
    }
    onViewPatient(patientId);
    onClose();
  };

  const handlePatientKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!canViewPatient) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleViewPatient();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('appointments.editAppointment')}
      footer={footer}
    >
      {showPatientSection ? (
        <Box
          sx={{
            mb: 2,
            p: '0.75rem 1rem',
            borderRadius: 'var(--radius-md, 6px)',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'action.hover',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Box
              sx={[
                canViewPatient ? pageLayoutSx.monthlyRevenuePatientRowClickable : null,
                { minWidth: 0, flex: 1 },
              ]}
              role={canViewPatient ? 'button' : undefined}
              tabIndex={canViewPatient ? 0 : undefined}
              onClick={canViewPatient ? handleViewPatient : undefined}
              onKeyDown={canViewPatient ? handlePatientKeyDown : undefined}
              aria-label={
                canViewPatient && patientDisplayName.length > 0
                  ? t('invoices.viewPatient')
                  : undefined
              }
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mb: 0.5 }}
              >
                {t('common.patient')}
              </Typography>
              {isLoadingPatient ? (
                <CircularProgress size={18} aria-label={t('common.loading')} />
              ) : (
                <Typography
                  component="div"
                  sx={{
                    fontWeight: 600,
                    fontSize: '1rem',
                    color: canViewPatient ? 'primary.main' : 'text.primary',
                  }}
                >
                  {patientDisplayName || '—'}
                </Typography>
              )}
            </Box>
            {canViewPatient ? (
              <Button
                type="button"
                variant="outlined"
                color="primary"
                size="small"
                onClick={handleViewPatient}
              >
                {t('invoices.viewPatient')}
              </Button>
            ) : null}
          </Box>
        </Box>
      ) : null}
      <Box
        component="form"
        id="edit-appointment-form"
        onSubmit={handleSubmit}
        sx={layoutSx.modalInlineForm}
      >
        <Box sx={layoutSx.formRow}>
          <DateTimePicker
            id="edit-appointment-datetime"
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

        <Box
          sx={{
            ...layoutSx.formGroup,
            display: 'flex',
            justifyContent: 'flex-start',
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <FormControlLabel
            control={
              <Checkbox
                name="cancelled"
                checked={formData.cancelled}
                onChange={(_event, checked) => {
                  setFormData(prev => ({
                    ...prev,
                    cancelled: checked,
                    ...(checked
                      ? {
                          noShow: false,
                          paymentStatus: PaymentStatus.UNPAID,
                          paymentMethod: undefined,
                          paidAt: '',
                        }
                      : {}),
                  }));
                }}
              />
            }
            label={t('appointments.cancelled')}
          />
          <FormControlLabel
            control={
              <Checkbox
                name="noShow"
                checked={formData.noShow}
                onChange={(_event, checked) => {
                  setFormData(prev => ({
                    ...prev,
                    noShow: checked,
                    ...(checked
                      ? {
                          cancelled: false,
                          paymentStatus: PaymentStatus.UNPAID,
                          paymentMethod: undefined,
                          paidAt: '',
                        }
                      : {}),
                  }));
                }}
              />
            }
            label={t('appointments.noShow')}
          />
        </Box>

        <Box sx={pageLayoutSx.formSectionPage}>
          <FormSelect
            name="paymentStatus"
            label={t('invoices.paymentStatus')}
            value={
              formData.cancelled || formData.noShow ? PaymentStatus.UNPAID : formData.paymentStatus
            }
            onChange={handleChange}
            disabled={formData.cancelled || formData.noShow}
            options={[
              { value: PaymentStatus.UNPAID, label: t('invoices.unpaid') },
              { value: PaymentStatus.PAID, label: t('invoices.paid') },
            ]}
          />

          {!formData.cancelled &&
            !formData.noShow &&
            formData.paymentStatus === PaymentStatus.PAID && (
              <>
                <FormSelect
                  name="paymentMethod"
                  label={t('invoices.paymentMethod')}
                  value={formData.paymentMethod || ''}
                  onChange={handleChange}
                  options={[
                    { value: PaymentMethod.CASH, label: t('invoices.paymentMethods.cash') },
                    {
                      value: PaymentMethod.CREDIT_CARD,
                      label: t('invoices.paymentMethods.credit_card'),
                    },
                    { value: PaymentMethod.CHECK, label: t('invoices.paymentMethods.check') },
                    {
                      value: PaymentMethod.BANK_TRANSFER,
                      label: t('invoices.paymentMethods.bank_transfer'),
                    },
                    { value: PaymentMethod.OTHER, label: t('invoices.paymentMethods.other') },
                  ]}
                  placeholder={t('invoices.selectPaymentMethod')}
                />
                <DatePicker
                  id="edit-appointment-paid-at"
                  name="paidAt"
                  label={t('invoices.paymentDate')}
                  value={formData.paidAt}
                  onChange={handleChange}
                />
              </>
            )}
        </Box>
      </Box>
    </Modal>
  );
};

export default EditAppointmentModal;
