import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { FORM_GROUP, FORM_ROW, FORM_SECTION } from '@/lib/layout-classes';

import type { BillingSession, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import {
  Modal,
  FormInput,
  FormTextarea,
  Button,
  DateTimePicker,
  DatePicker,
  FormSelect,
} from './shared';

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
};

interface EditAppointmentModalProps {
  appointment: AppointmentWithPatient | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedAppointment: BillingSession) => void;
}

const EditAppointmentModal: React.FC<EditAppointmentModalProps> = ({
  appointment,
  isOpen,
  onClose,
  onSave,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [formData, setFormData] = useState<EditAppointmentFormData>(initialFormData);

  useEffect(() => {
    if (appointment) {
      try {
        const appointmentDate = appointment.date ? new Date(appointment.date) : new Date();
        const paidAtDate = appointment.paidAt
          ? new Date(appointment.paidAt).toISOString().split('T')[0]
          : '';

        // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: sync form with appointment when editing
        setFormData({
          datetime: appointmentDate.toISOString().slice(0, 16), // YYYY-MM-DDTHH:MM format for datetime-local
          duration: (appointment.duration || 60).toString(),
          price: (appointment.price || 0).toString(),
          notes: appointment.notes || '',
          paymentStatus: appointment.paymentStatus || PaymentStatus.UNPAID,
          paymentMethod: appointment.paymentMethod || undefined,
          paidAt: paidAtDate,
          cancelled: appointment.cancelled === true,
        });
      } catch (error) {
        console.error('Error initializing form data:', error);
      }
    }
  }, [appointment]);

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

      const updateData: Partial<BillingSession> = {
        date: isoDateTime,
        duration: parseInt(formData.duration, 10),
        price: parseFloat(formData.price),
        notes: formData.notes || undefined,
        cancelled: formData.cancelled,
        // If cancelled, force unpaid status and clear payment info
        paymentStatus: formData.cancelled ? PaymentStatus.UNPAID : formData.paymentStatus,
        paymentMethod: formData.cancelled
          ? undefined
          : formData.paymentStatus === PaymentStatus.PAID && formData.paymentMethod
            ? formData.paymentMethod
            : undefined,
        paidAt: formData.cancelled
          ? undefined
          : formData.paymentStatus === PaymentStatus.PAID && formData.paidAt
            ? new Date(formData.paidAt + 'T00:00:00').toISOString()
            : undefined,
      };

      const updated = await window.electronAPI.billing.update(appointment.id, updateData);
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
      <Button type="button" variant="secondary" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" form="edit-appointment-form" variant="primary">
        {t('common.save')}
      </Button>
    </>
  );

  const patientName = appointment?.patient
    ? `${appointment.patient.firstName} ${appointment.patient.lastName}`
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('appointments.editAppointment')}
      footer={footer}
    >
      {patientName && (
        <div
          className={FORM_GROUP}
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            background: 'var(--color-surface-alt, #f5f5f5)',
            borderRadius: 'var(--radius-md, 6px)',
          }}
        >
          <label
            className="form-label"
            style={{
              fontSize: '0.75rem',
              color: 'var(--color-text-muted, #666)',
              marginBottom: '0.25rem',
            }}
          >
            {t('common.patient')}
          </label>
          <div style={{ fontWeight: 600, fontSize: '1rem' }}>{patientName}</div>
        </div>
      )}
      <form id="edit-appointment-form" onSubmit={handleSubmit} className="form">
        <div className={FORM_ROW}>
          <DateTimePicker
            id="edit-appointment-datetime"
            name="datetime"
            label={t('common.dateTime')}
            required
            value={formData.datetime}
            onChange={handleChange}
          />
          <FormInput
            type="number"
            name="duration"
            label={t('common.duration')}
            required
            min={1}
            value={formData.duration}
            onChange={handleChange}
          />
        </div>
        <FormInput
          type="number"
          name="price"
          label={t('common.price')}
          required
          step="0.01"
          min={0}
          value={formData.price}
          onChange={handleChange}
        />
        <FormTextarea
          name="notes"
          label={t('common.notes')}
          rows={4}
          value={formData.notes}
          onChange={handleChange}
        />

        <div
          className={FORM_GROUP}
          style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}
        >
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: 'pointer',
              marginBottom: 0,
            }}
          >
            <input
              type="checkbox"
              name="cancelled"
              checked={formData.cancelled}
              onChange={handleChange}
            />
            <span>{t('appointments.cancelled')}</span>
          </label>
        </div>

        <div className={FORM_SECTION}>
          <FormSelect
            name="paymentStatus"
            label={t('invoices.paymentStatus')}
            value={formData.paymentStatus}
            onChange={handleChange}
            options={[
              { value: PaymentStatus.UNPAID, label: t('invoices.unpaid') },
              { value: PaymentStatus.PAID, label: t('invoices.paid') },
            ]}
          />

          {!formData.cancelled && formData.paymentStatus === PaymentStatus.PAID && (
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
        </div>
      </form>
    </Modal>
  );
};

export default EditAppointmentModal;
