import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  createBillingSession,
  deleteBillingSession,
  listBillingSessionsPage,
} from '@/application-client/billing-client';
import { deleteGdprPatientData, exportGdprPatientData } from '@/application-client/gdpr-client';
import { getPatientById } from '@/application-client/patients-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import { PaymentStatus, type BillingSession, type Patient } from '../../shared/types';
import { useAppShell } from '../contexts/AppShellContext';
import { useNotificationContext } from '../contexts/NotificationContext';

import CreateAppointmentModal from './CreateAppointmentModal';
import { Badge, ConfirmDialog, EmptyState } from './shared';

const PATIENT_APPOINTMENTS_PAGE_SIZE = 100;

interface PatientDetailViewProps {
  patientId: number | null;
  refreshDetailKey?: number;
  onBack: () => void;
  onEdit: (id: number) => void;
}

const PatientDetailView: React.FC<PatientDetailViewProps> = ({
  patientId,
  refreshDetailKey,
  onBack,
  onEdit,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const { refreshPatientsList } = useAppShell();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<BillingSession[]>([]);
  const [appointmentsPage, setAppointmentsPage] = useState(0);
  const [appointmentsTotalCount, setAppointmentsTotalCount] = useState(0);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    appointmentId: number;
  } | null>(null);
  const [showGdprErasureConfirm, setShowGdprErasureConfirm] = useState(false);

  const loadPatient = async () => {
    if (!patientId) return;
    try {
      const loadedPatient = await getPatientById(patientId);
      if (loadedPatient) {
        setPatient(loadedPatient);
      }
    } catch (error) {
      console.error('Error loading patient:', error);
      showError(t('patients.loadError'));
    }
  };

  const fetchAppointmentsAt = useCallback(
    async (page: number): Promise<void> => {
      if (!patientId) return;
      try {
        const pageResult = await listBillingSessionsPage({
          patientId,
          patientNameQuery: '',
          dateFrom: '',
          dateTo: '',
          page,
          pageSize: PATIENT_APPOINTMENTS_PAGE_SIZE,
        });
        setAppointments(
          pageResult.sessions.map(({ patient: _patient, ...session }) => session as BillingSession)
        );
        setAppointmentsTotalCount(pageResult.totalCount);
      } catch (error) {
        console.error('Error loading appointments:', error);
        showError(t('patients.appointmentsLoadError'));
      }
    },
    [patientId, showError, t]
  );

  useEffect(() => {
    setAppointmentsPage(0);
  }, [patientId, refreshDetailKey]);

  useEffect(() => {
    if (patientId) {
      void loadPatient();
    }
  }, [patientId, refreshDetailKey]);

  useEffect(() => {
    if (!patientId) {
      return;
    }
    void fetchAppointmentsAt(appointmentsPage);
  }, [patientId, appointmentsPage, refreshDetailKey, fetchAppointmentsAt]);

  const appointmentsTotalPages = Math.max(
    1,
    Math.ceil(appointmentsTotalCount / PATIENT_APPOINTMENTS_PAGE_SIZE)
  );
  const appointmentsClampedPage = Math.min(
    appointmentsPage,
    Math.max(0, appointmentsTotalPages - 1)
  );

  useEffect(() => {
    if (appointmentsPage !== appointmentsClampedPage) {
      setAppointmentsPage(appointmentsClampedPage);
    }
  }, [appointmentsPage, appointmentsClampedPage]);

  const handleDeleteAppointment = (id: number) => {
    setConfirmDelete({ isOpen: true, appointmentId: id });
  };

  const confirmDeleteAppointment = async () => {
    if (!confirmDelete) return;
    try {
      await deleteBillingSession(confirmDelete.appointmentId);
      await fetchAppointmentsAt(appointmentsPage);
      showSuccess(t('patients.appointmentDeleteSuccess'));
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting appointment:', error);
      showError(t('patients.deleteError'));
      setConfirmDelete(null);
    }
  };

  const handleCreateAppointment = async (
    appointmentData: Omit<BillingSession, 'id' | 'createdAt'>
  ) => {
    if (!patientId) return;
    try {
      await createBillingSession(appointmentData);
      setShowAppointmentModal(false);
      setAppointmentsPage(0);
      await fetchAppointmentsAt(0);
      showSuccess(t('patients.appointmentAddSuccess'));
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('patients.appointmentAddError'));
    }
  };

  const handleGdprExport = async () => {
    if (!patientId) return;
    try {
      const result = await exportGdprPatientData(patientId);
      if (result.cancelled) return;
      if (result.success && result.path) {
        showSuccess(t('gdpr.exportSuccess', { path: result.path }), result.path);
      } else {
        showError(t('gdpr.exportError'));
      }
    } catch (error) {
      console.error('Error exporting patient data:', error);
      showError(t('gdpr.exportError'));
    }
  };

  const handleGdprErasure = async () => {
    if (!patientId) return;
    try {
      const result = await deleteGdprPatientData(patientId);
      if (result.success) {
        showSuccess(t('gdpr.erasureSuccess'));
        refreshPatientsList();
        onBack();
      } else {
        showError(result.error || t('gdpr.erasureError'));
      }
    } catch (error) {
      console.error('Error performing GDPR erasure:', error);
      showError(t('gdpr.erasureError'));
    } finally {
      setShowGdprErasureConfirm(false);
    }
  };

  if (!patient) {
    return (
      <FeaturePageLayout
        actions={
          <Button type="button" variant="outlined" color="secondary" onClick={onBack}>
            ← {t('patients.back')}
          </Button>
        }
      >
        <EmptyState description={t('patients.loading')} />
      </FeaturePageLayout>
    );
  }

  return (
    <FeaturePageLayout
      actions={
        <Button type="button" variant="outlined" color="secondary" onClick={onBack}>
          ← {t('patients.back')}
        </Button>
      }
    >
      <div id="patient-detail-content" data-testid="patient-detail-page">
        <Box sx={[pageLayoutSx.contentSurface, pageLayoutSx.patientDetailInfo]}>
          <Typography component="h3" sx={pageLayoutSx.patientDetailInfoH3}>
            {patient.firstName} {patient.lastName}
          </Typography>
          {patient.dateOfBirth && (
            <p>
              <strong>{t('patients.dateOfBirth')}:</strong> {patient.dateOfBirth}
            </p>
          )}
          {patient.address && (
            <p>
              <strong>{t('patients.address')}:</strong> {patient.address}
            </p>
          )}
          {patient.city && patient.postalCode && (
            <p>
              <strong>{t('patients.city')}:</strong> {patient.postalCode} {patient.city}
            </p>
          )}
          {patient.phone && (
            <p>
              <strong>{t('patients.phone')}:</strong> {patient.phone}
            </p>
          )}
          {patient.email && (
            <p>
              <strong>{t('patients.email')}:</strong> {patient.email}
            </p>
          )}
          {patient.socialSecurityNumber && (
            <p>
              <strong>{t('patients.socialSecurityNumber')}:</strong> {patient.socialSecurityNumber}
            </p>
          )}
          {patient.notes && (
            <p>
              <strong>{t('patients.notes')}:</strong> {patient.notes}
            </p>
          )}
          <Box sx={{ mt: 2 }}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              size="small"
              onClick={() => patient.id && onEdit(patient.id)}
            >
              {t('common.edit')}
            </Button>
          </Box>
        </Box>
        <Box sx={[pageLayoutSx.contentSurface, pageLayoutSx.patientAppointmentsSection]}>
          <Box sx={pageLayoutSx.sectionHeader}>
            <Typography component="h3" sx={pageLayoutSx.sectionHeaderH3}>
              {t('patients.appointments')}
            </Typography>
            <Button
              type="button"
              variant="contained"
              color="primary"
              size="small"
              onClick={() => setShowAppointmentModal(true)}
            >
              + {t('patients.addAppointment')}
            </Button>
          </Box>
          <Box sx={pageLayoutSx.appointmentsList}>
            {appointments.length === 0 ? (
              <EmptyState variant="inline" description={t('patients.noAppointments')} />
            ) : (
              appointments.map(appointment => {
                const date = new Date(appointment.date);
                const formattedDate = date.toLocaleDateString('fr-FR', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                });
                const isCancelled = appointment.cancelled === true;
                const isNoShow = appointment.noShow === true;
                return (
                  <Box
                    key={appointment.id}
                    sx={[
                      pageLayoutSx.appointmentItem,
                      isCancelled && {
                        borderLeft: '4px solid',
                        borderLeftColor: 'error.main',
                        opacity: 0.85,
                      },
                    ]}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={layoutSx.uiCluster}>
                        <Typography component="strong" sx={pageLayoutSx.appointmentInfoStrong}>
                          {formattedDate}
                        </Typography>
                        {isCancelled && (
                          <Badge variant="cancelled">{t('appointments.cancelled')}</Badge>
                        )}
                        {isNoShow && <Badge variant="unpaid">{t('appointments.noShow')}</Badge>}
                        {!isCancelled &&
                          !isNoShow &&
                          appointment.paymentStatus === PaymentStatus.PAID && (
                            <Badge variant="paid">{t('invoices.paid')}</Badge>
                          )}
                      </Box>
                      <Box sx={pageLayoutSx.appointmentDetails}>
                        {t('common.duration')}: {appointment.duration} {t('invoices.min')} |{' '}
                        {t('common.price')}: {appointment.price.toFixed(2)} €
                        {appointment.notes ? ` | ${appointment.notes}` : ''}
                      </Box>
                    </Box>
                    <Box sx={pageLayoutSx.appointmentActions}>
                      <Button
                        type="button"
                        variant="contained"
                        color="error"
                        size="small"
                        onClick={() => appointment.id && handleDeleteAppointment(appointment.id)}
                      >
                        {t('common.delete')}
                      </Button>
                    </Box>
                  </Box>
                );
              })
            )}
          </Box>
          {appointmentsTotalCount > 0 ? (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
                mt: 1.5,
              }}
            >
              <Typography variant="caption" color="text.secondary">
                {t('billing.sessionsPaginationSummary', {
                  total: appointmentsTotalCount,
                  page: appointmentsClampedPage + 1,
                  pages: appointmentsTotalPages,
                })}
              </Typography>
              {appointmentsTotalPages > 1 ? (
                <>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    size="small"
                    onClick={() => setAppointmentsPage(prev => Math.max(0, prev - 1))}
                    disabled={appointmentsClampedPage === 0}
                  >
                    {t('appointments.paginationPrev')}
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    size="small"
                    onClick={() =>
                      setAppointmentsPage(prev => Math.min(appointmentsTotalPages - 1, prev + 1))
                    }
                    disabled={appointmentsClampedPage >= appointmentsTotalPages - 1}
                  >
                    {t('appointments.paginationNext')}
                  </Button>
                </>
              ) : null}
            </Box>
          ) : null}
        </Box>
        <CreateAppointmentModal
          isOpen={showAppointmentModal}
          onClose={() => setShowAppointmentModal(false)}
          onSave={handleCreateAppointment}
          defaultPatientId={patient.id}
          defaultPatientName={`${patient.firstName} ${patient.lastName}`}
        />
        {/* GDPR Data Subject Rights */}
        <Box sx={layoutSx.uiSectionDividerTop}>
          <Typography component="h3" sx={layoutSx.uiMutedHeading}>
            {t('gdpr.patientRights.title')}
          </Typography>
          <Box sx={{ ...layoutSx.uiCluster, gap: 1.5 }}>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              size="small"
              onClick={handleGdprExport}
            >
              {t('gdpr.patientRights.exportData')}
            </Button>
            <Button
              type="button"
              variant="contained"
              color="error"
              size="small"
              onClick={() => setShowGdprErasureConfirm(true)}
            >
              {t('gdpr.patientRights.eraseData')}
            </Button>
          </Box>
        </Box>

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
        <ConfirmDialog
          isOpen={showGdprErasureConfirm}
          title={t('gdpr.patientRights.erasureConfirmTitle')}
          message={t('gdpr.patientRights.erasureConfirmMessage')}
          confirmText={t('gdpr.patientRights.confirmErasure')}
          cancelText={t('common.cancel')}
          variant="danger"
          onConfirm={handleGdprErasure}
          onCancel={() => setShowGdprErasureConfirm(false)}
        />
      </div>
    </FeaturePageLayout>
  );
};

export default PatientDetailView;
