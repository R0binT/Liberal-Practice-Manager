import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import CalendarView from './CalendarView';
import CreateAppointmentModal from './CreateAppointmentModal';
import EditAppointmentModal from './EditAppointmentModal';
import { ConfirmDialog, DatePicker, EmptyState } from './shared';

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
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {t('appointments.title')}
        </Typography>
        <Button
          type="button"
          variant="contained"
          color="primary"
          onClick={() => setShowCreateModal(true)}
        >
          + {t('appointments.newAppointment')}
        </Button>
      </Box>

      <Box sx={pageLayoutSx.appointmentsLayout}>
        <Box sx={pageLayoutSx.appointmentsFiltersSidebar}>
          <Box sx={pageLayoutSx.filtersHeader}>
            <Typography component="h3" sx={pageLayoutSx.filtersHeaderH3}>
              {t('appointments.filters')}
            </Typography>
          </Box>
          <Box sx={pageLayoutSx.filtersContent}>
            <Box sx={[layoutSx.formGroup, { mb: 0 }]}>
              <label htmlFor="filter-patient">{t('appointments.filterByPatient')}</label>
              <Box
                component="select"
                id="filter-patient"
                sx={layoutSx.formControl}
                value={filterPatientId || ''}
                onChange={e => setFilterPatientId(e.target.value ? parseInt(e.target.value) : null)}
              >
                <option value="">{t('appointments.allPatients')}</option>
                {patients.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
              </Box>
            </Box>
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
              <Box sx={layoutSx.filtersFormActions}>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  size="small"
                  onClick={() => {
                    setFilterPatientId(null);
                    setFilterDateStart('');
                    setFilterDateEnd('');
                  }}
                >
                  {t('appointments.reset')}
                </Button>
              </Box>
            )}
          </Box>
        </Box>

        <Box sx={pageLayoutSx.appointmentsContent}>
          <Box sx={pageLayoutSx.appointmentsViewControls}>
            <Box sx={pageLayoutSx.viewModeSelector}>
              <Typography component="label" sx={pageLayoutSx.viewModeLabel}>
                {t('appointments.view')}:
              </Typography>
              <Box sx={pageLayoutSx.viewModeButtons}>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'list' ? 'contained' : 'outlined'}
                  color={viewMode === 'list' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('list')}
                >
                  {t('appointments.list')}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'calendar' ? 'contained' : 'outlined'}
                  color={viewMode === 'calendar' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('calendar')}
                >
                  {t('appointments.calendar')}
                </Button>
              </Box>
            </Box>
          </Box>

          {viewMode === 'list' ? (
            <Box sx={layoutSx.listContainer}>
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
                    <Box
                      key={appointment.id}
                      sx={[
                        pageLayoutSx.appointmentItem,
                        { cursor: 'pointer' },
                        isCancelled && {
                          borderLeft: '4px solid',
                          borderLeftColor: '#dc3545',
                          opacity: 0.7,
                        },
                      ]}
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
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box
                          sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}
                        >
                          <Typography component="strong" sx={pageLayoutSx.appointmentInfoStrong}>
                            {formattedDate}
                          </Typography>
                          {isCancelled && (
                            <span className="inline-block rounded-xl bg-[#dc3545] px-3 py-1 text-[0.8rem] font-semibold text-white">
                              {t('appointments.cancelled')}
                            </span>
                          )}
                          {!isCancelled && isPaid && (
                            <Box
                              component="span"
                              sx={[layoutSx.paymentStatusBadge, layoutSx.paymentStatusBadgePaid]}
                            >
                              {t('invoices.paid')}
                            </Box>
                          )}
                          {!isCancelled && isPaid && appointment.paymentMethod && (
                            <Box component="span" sx={layoutSx.paymentMethodBadge}>
                              {paymentMethodLabels[appointment.paymentMethod]}
                            </Box>
                          )}
                        </Box>
                        <Box sx={{ my: 1, fontSize: '1.1rem', fontWeight: 600, color: '#2c3e50' }}>
                          {appointment.patient?.firstName || ''}{' '}
                          {appointment.patient?.lastName || ''}
                        </Box>
                        <Box sx={pageLayoutSx.appointmentDetails}>
                          <span>
                            {t('common.duration')}: {appointment.duration} {t('invoices.min')}
                          </span>
                          <span>•</span>
                          <span>
                            {t('common.price')}: {appointment.price.toFixed(2)} €
                          </span>
                          {appointment.notes && <span>• {appointment.notes}</span>}
                        </Box>
                      </Box>
                      <Box sx={pageLayoutSx.appointmentActions} onClick={e => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="contained"
                          color="primary"
                          size="small"
                          onClick={() => appointment.id && handleEdit(appointment)}
                        >
                          {t('common.edit')}
                        </Button>
                        <Button
                          type="button"
                          variant="contained"
                          color="error"
                          size="small"
                          onClick={() => appointment.id && handleDelete(appointment.id)}
                        >
                          {t('common.delete')}
                        </Button>
                      </Box>
                    </Box>
                  );
                })
              )}
            </Box>
          ) : (
            <CalendarView
              appointments={filteredAppointments}
              currentMonth={calendarMonth}
              onMonthChange={setCalendarMonth}
              onAppointmentClick={handleEdit}
            />
          )}
        </Box>
      </Box>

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
    </Box>
  );
};

export default AppointmentsView;
