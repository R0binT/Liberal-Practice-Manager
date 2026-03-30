import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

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
    <div className="view active">
      <div className="view-header">
        <h2>{t('appointments.title')}</h2>
        <Button type="button" variant="primary" onClick={() => setShowCreateModal(true)}>
          + {t('appointments.newAppointment')}
        </Button>
      </div>

      <div className="appointments-layout">
        <div className="appointments-filters-sidebar">
          <div className="filters-header">
            <h3>{t('appointments.filters')}</h3>
          </div>
          <div className="filters-content">
            <div className="form-group">
              <label htmlFor="filter-patient">{t('appointments.filterByPatient')}</label>
              <select
                id="filter-patient"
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
              <div className="form-actions">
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

        <div className="appointments-content">
          <div className="appointments-view-controls">
            <div className="view-mode-selector">
              <label>{t('appointments.view')}:</label>
              <div className="view-mode-buttons">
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
            <div className="list-container">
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
                      className="appointment-item"
                      style={
                        isCancelled
                          ? { opacity: 0.7, borderLeft: '4px solid #dc3545', cursor: 'pointer' }
                          : { cursor: 'pointer' }
                      }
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
                      <div className="appointment-info">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong style={{ fontSize: '1.1rem' }}>{formattedDate}</strong>
                          {isCancelled && (
                            <span
                              className="payment-status-badge"
                              style={{ backgroundColor: '#dc3545', color: 'white' }}
                            >
                              {t('appointments.cancelled')}
                            </span>
                          )}
                          {!isCancelled && isPaid && (
                            <span className={`payment-status-badge paid`}>
                              {t('invoices.paid')}
                            </span>
                          )}
                          {!isCancelled && isPaid && appointment.paymentMethod && (
                            <span className="payment-method-badge">
                              {paymentMethodLabels[appointment.paymentMethod]}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: '1.1rem',
                            fontWeight: 600,
                            color: '#2c3e50',
                            marginTop: '0.5rem',
                            marginBottom: '0.5rem',
                          }}
                        >
                          {appointment.patient?.firstName || ''}{' '}
                          {appointment.patient?.lastName || ''}
                        </div>
                        <div className="appointment-details">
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
                      <div className="appointment-actions" onClick={e => e.stopPropagation()}>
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
