import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  APPOINTMENT_ACTIONS,
  APPOINTMENT_DETAILS,
  APPOINTMENT_INFO_STRONG,
  APPOINTMENTS_CONTENT,
  APPOINTMENTS_FILTERS_SIDEBAR,
  APPOINTMENTS_LAYOUT,
  APPOINTMENTS_VIEW_CONTROLS,
  APPOINTMENT_ITEM,
  FILTERS_CONTENT,
  FILTERS_FORM_ACTIONS,
  FILTERS_HEADER,
  FILTERS_HEADER_H3,
  FORM_CONTROL,
  FORM_GROUP,
  LIST_CONTAINER,
  PAYMENT_METHOD_BADGE,
  PAYMENT_STATUS_BADGE,
  PAYMENT_STATUS_BADGE_PAID,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_MODE_BUTTONS,
  VIEW_MODE_LABEL,
  VIEW_MODE_SELECTOR,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { BillingSession, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import CalendarView from './CalendarView';
import CreateAppointmentModal from './CreateAppointmentModal';
import EditAppointmentModal from './EditAppointmentModal';
import { Button, ConfirmDialog, DatePicker, EmptyState } from './shared';

const AppointmentsView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [appointments, setAppointments] = useState<(BillingSession & { patient: Patient })[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [filterPatientId, setFilterPatientId] = useState<number | null>(null);
  const [filterDateStart, setFilterDateStart] = useState<string>('');
  const [filterDateEnd, setFilterDateEnd] = useState<string>('');
  const [editingAppointment, setEditingAppointment] = useState<BillingSession | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    appointmentId: number;
  } | null>(null);

  const loadAppointments = async () => {
    try {
      const allAppointments = await window.electronAPI.billing.getAll();
      setAppointments(allAppointments);
    } catch (error) {
      console.error('Error loading appointments:', error);
      showError(t('appointments.loadError'));
    }
  };

  const loadPatients = async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
    }
  };

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: load data on mount */
    loadAppointments();
    loadPatients();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: reload when filters change
    loadAppointments();
  }, [filterPatientId, filterDateStart, filterDateEnd]);

  const handleDelete = (id: number) => {
    setConfirmDelete({ isOpen: true, appointmentId: id });
  };

  const confirmDeleteAppointment = async () => {
    if (!confirmDelete) return;
    try {
      await window.electronAPI.billing.delete(confirmDelete.appointmentId);
      loadAppointments();
      showSuccess(t('appointments.deleteSuccess'));
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting appointment:', error);
      showError(t('appointments.deleteError'));
      setConfirmDelete(null);
    }
  };

  const handleEdit = (appointment: BillingSession) => {
    setEditingAppointment(appointment);
  };

  const handleAppointmentUpdated = async (_updatedAppointment: BillingSession) => {
    await loadAppointments();
    setEditingAppointment(null);
  };

  const handleCreateAppointment = async (
    appointmentData: Omit<BillingSession, 'id' | 'createdAt'>
  ) => {
    try {
      await window.electronAPI.billing.create(appointmentData);
      await loadAppointments();
      setShowCreateModal(false);
      showSuccess(t('appointments.createSuccess'));
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('appointments.createError'));
    }
  };

  const filteredAppointments = appointments.filter(apt => {
    if (filterPatientId && apt.patientId !== filterPatientId) return false;
    if (filterDateStart && apt.date < filterDateStart) return false;
    if (filterDateEnd && apt.date > filterDateEnd) return false;
    return true;
  });

  const sortedAppointments = [...filteredAppointments].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return (
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <h2 className={VIEW_HEADER_TITLE}>{t('appointments.title')}</h2>
        <Button type="button" variant="primary" onClick={() => setShowCreateModal(true)}>
          + {t('appointments.newAppointment')}
        </Button>
      </div>

      <div className={APPOINTMENTS_LAYOUT}>
        <div className={APPOINTMENTS_FILTERS_SIDEBAR}>
          <div className={FILTERS_HEADER}>
            <h3 className={FILTERS_HEADER_H3}>{t('appointments.filters')}</h3>
          </div>
          <div className={FILTERS_CONTENT}>
            <div className={cn(FORM_GROUP, '!mb-0')}>
              <label htmlFor="filter-patient">{t('appointments.filterByPatient')}</label>
              <select
                id="filter-patient"
                className={FORM_CONTROL}
                value={filterPatientId || ''}
                onChange={e => setFilterPatientId(e.target.value ? parseInt(e.target.value) : null)}
              >
                <option value="">{t('appointments.allPatients')}</option>
                {patients.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
              </select>
            </div>
            <DatePicker
              id="filter-date-start"
              name="filter-date-start"
              label={t('appointments.dateStart')}
              value={filterDateStart}
              onChange={e => setFilterDateStart(e.target.value)}
            />
            <DatePicker
              id="filter-date-end"
              name="filter-date-end"
              label={t('appointments.dateEnd')}
              value={filterDateEnd}
              onChange={e => setFilterDateEnd(e.target.value)}
            />
            {(filterPatientId || filterDateStart || filterDateEnd) && (
              <div className={FILTERS_FORM_ACTIONS}>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  onClick={() => {
                    setFilterPatientId(null);
                    setFilterDateStart('');
                    setFilterDateEnd('');
                  }}
                >
                  {t('appointments.reset')}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className={APPOINTMENTS_CONTENT}>
          <div className={APPOINTMENTS_VIEW_CONTROLS}>
            <div className={VIEW_MODE_SELECTOR}>
              <label className={VIEW_MODE_LABEL}>{t('appointments.view')}:</label>
              <div className={VIEW_MODE_BUTTONS}>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'list' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('list')}
                >
                  {t('appointments.list')}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'calendar' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('calendar')}
                >
                  {t('appointments.calendar')}
                </Button>
              </div>
            </div>
          </div>

          {viewMode === 'list' ? (
            <div className={LIST_CONTAINER}>
              {sortedAppointments.length === 0 ? (
                <EmptyState
                  description={
                    filterPatientId || filterDateStart || filterDateEnd
                      ? t('appointments.noAppointmentsFiltered')
                      : t('appointments.noAppointments')
                  }
                />
              ) : (
                sortedAppointments.map(appointment => {
                  const date = new Date(appointment.date);
                  const formattedDate = date.toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  });
                  const isPaid = appointment.paymentStatus === PaymentStatus.PAID;
                  const isCancelled = appointment.cancelled === true;
                  const paymentMethodLabels: Record<PaymentMethod, string> = {
                    [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
                    [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
                    [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
                    [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
                    [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
                  };

                  return (
                    <div
                      key={appointment.id}
                      className={cn(
                        APPOINTMENT_ITEM,
                        'cursor-pointer',
                        isCancelled && 'border-l-4 border-[#dc3545] opacity-70'
                      )}
                      onClick={() => appointment.id && handleEdit(appointment)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          appointment.id && handleEdit(appointment);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className={APPOINTMENT_INFO_STRONG}>{formattedDate}</strong>
                          {isCancelled && (
                            <span className="inline-block rounded-xl bg-[#dc3545] px-3 py-1 text-[0.8rem] font-semibold text-white">
                              {t('appointments.cancelled')}
                            </span>
                          )}
                          {!isCancelled && isPaid && (
                            <span className={cn(PAYMENT_STATUS_BADGE, PAYMENT_STATUS_BADGE_PAID)}>
                              {t('invoices.paid')}
                            </span>
                          )}
                          {!isCancelled && isPaid && appointment.paymentMethod && (
                            <span className={PAYMENT_METHOD_BADGE}>
                              {paymentMethodLabels[appointment.paymentMethod]}
                            </span>
                          )}
                        </div>
                        <div className="my-2 text-[1.1rem] font-semibold text-[#2c3e50]">
                          {appointment.patient?.firstName || ''}{' '}
                          {appointment.patient?.lastName || ''}
                        </div>
                        <div className={APPOINTMENT_DETAILS}>
                          <span>
                            {t('common.duration')}: {appointment.duration} {t('invoices.min')}
                          </span>
                          <span>•</span>
                          <span>
                            {t('common.price')}: {appointment.price.toFixed(2)} €
                          </span>
                          {appointment.notes && <span>• {appointment.notes}</span>}
                        </div>
                      </div>
                      <div className={APPOINTMENT_ACTIONS} onClick={e => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="primary"
                          size="small"
                          onClick={() => appointment.id && handleEdit(appointment)}
                        >
                          {t('common.edit')}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="small"
                          onClick={() => appointment.id && handleDelete(appointment.id)}
                        >
                          {t('common.delete')}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <CalendarView
              appointments={filteredAppointments}
              currentMonth={calendarMonth}
              onMonthChange={setCalendarMonth}
              onAppointmentClick={handleEdit}
            />
          )}
        </div>
      </div>

      {showCreateModal && (
        <CreateAppointmentModal
          patients={patients}
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSave={handleCreateAppointment}
        />
      )}

      <EditAppointmentModal
        appointment={editingAppointment}
        isOpen={editingAppointment !== null}
        onClose={() => setEditingAppointment(null)}
        onSave={handleAppointmentUpdated}
      />

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title={t('appointments.deleteTitle')}
        message={t('appointments.deleteMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={confirmDeleteAppointment}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};

export default AppointmentsView;
