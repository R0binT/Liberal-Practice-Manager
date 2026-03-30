import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { Patient, BillingSession } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import CreateAppointmentModal from './CreateAppointmentModal';
import { ConfirmDialog, EmptyState } from './shared';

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
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<BillingSession[]>([]);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    appointmentId: number;
  } | null>(null);
  const [showGdprErasureConfirm, setShowGdprErasureConfirm] = useState(false);

  const loadPatient = async () => {
    if (!patientId) return;
    try {
      const loadedPatient = await window.electronAPI.patients.getById(patientId);
      if (loadedPatient) {
        setPatient(loadedPatient);
      }
    } catch (error) {
      console.error('Error loading patient:', error);
      showError(t('patients.loadError'));
    }
  };

  const loadAppointments = async () => {
    if (!patientId) return;
    try {
      const loadedAppointments = await window.electronAPI.billing.getByPatient(patientId);
      setAppointments(loadedAppointments);
    } catch (error) {
      console.error('Error loading appointments:', error);
      showError(t('patients.appointmentsLoadError'));
    }
  };

  useEffect(() => {
    if (patientId) {
      /* eslint-disable react-hooks/set-state-in-effect -- intentional: load data when patientId/refreshDetailKey change */
      loadPatient();
      loadAppointments();
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [patientId, refreshDetailKey]);

  const handleDeleteAppointment = (id: number) => {
    setConfirmDelete({ isOpen: true, appointmentId: id });
  };

  const confirmDeleteAppointment = async () => {
    if (!confirmDelete) return;
    try {
      await window.electronAPI.billing.delete(confirmDelete.appointmentId);
      loadAppointments();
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
      await window.electronAPI.billing.create(appointmentData);
      setShowAppointmentModal(false);
      await loadAppointments();
      showSuccess(t('patients.appointmentAddSuccess'));
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('patients.appointmentAddError'));
    }
  };

  const handleGdprExport = async () => {
    if (!patientId) return;
    try {
      const result = await window.electronAPI.gdpr.exportPatientData(patientId);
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
      const result = await window.electronAPI.gdpr.deletePatientData(patientId);
      if (result.success) {
        showSuccess(t('gdpr.erasureSuccess'));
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
      <Box sx={layoutSx.viewShell}>
        <Box sx={layoutSx.viewHeader}>
          <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
            {t('patients.detailsTitle')}
          </Typography>
          <Button type="button" variant="outlined" color="secondary" onClick={onBack}>
            ← {t('patients.back')}
          </Button>
        </Box>
        <EmptyState description={t('patients.loading')} />
      </Box>
    );
  }

  return (
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {patient.firstName} {patient.lastName}
        </Typography>
        <Button type="button" variant="outlined" color="secondary" onClick={onBack}>
          ← {t('patients.back')}
        </Button>
      </Box>
      <div id="patient-detail-content">
        <Box sx={pageLayoutSx.patientDetailInfo}>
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
          <div style={{ marginTop: '1rem' }}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              size="small"
              onClick={() => patient.id && onEdit(patient.id)}
            >
              {t('common.edit')}
            </Button>
          </div>
        </Box>
        <Box sx={pageLayoutSx.patientAppointmentsSection}>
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
                return (
                  <Box
                    key={appointment.id}
                    sx={[
                      pageLayoutSx.appointmentItem,
                      isCancelled && {
                        borderLeft: '4px solid',
                        borderLeftColor: '#dc3545',
                        opacity: 0.7,
                      },
                    ]}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                        <Typography component="strong" sx={pageLayoutSx.appointmentInfoStrong}>
                          {formattedDate}
                        </Typography>
                        {isCancelled && (
                          <span className="inline-block rounded-xl bg-[#dc3545] px-3 py-1 text-[0.8rem] font-semibold text-white">
                            {t('appointments.cancelled')}
                          </span>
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
        </Box>
        <CreateAppointmentModal
          isOpen={showAppointmentModal}
          onClose={() => setShowAppointmentModal(false)}
          onSave={handleCreateAppointment}
          defaultPatientId={patient.id}
          defaultPatientName={`${patient.firstName} ${patient.lastName}`}
        />
        {/* GDPR Data Subject Rights */}
        <div
          style={{
            marginTop: '2rem',
            paddingTop: '1.5rem',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <h3
            style={{ fontSize: '0.95rem', marginBottom: '0.75rem', color: 'var(--text-secondary)' }}
          >
            {t('gdpr.patientRights.title')}
          </h3>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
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
          </div>
        </div>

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
    </Box>
  );
};

export default PatientDetailView;
