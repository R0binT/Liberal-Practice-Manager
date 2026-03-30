import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  APPOINTMENT_ACTIONS,
  APPOINTMENT_DETAILS,
  APPOINTMENT_INFO_STRONG,
  APPOINTMENTS_LIST,
  APPOINTMENT_ITEM,
  PATIENT_APPOINTMENTS_SECTION,
  PATIENT_DETAIL_INFO,
  PATIENT_DETAIL_INFO_H3,
  SECTION_HEADER,
  SECTION_HEADER_H3,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { Patient, BillingSession } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import CreateAppointmentModal from './CreateAppointmentModal';
import { Button, ConfirmDialog, EmptyState } from './shared';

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
      <div className={VIEW_SHELL}>
        <div className={VIEW_HEADER}>
          <h2 className={VIEW_HEADER_TITLE}>{t('patients.detailsTitle')}</h2>
          <Button type="button" variant="secondary" onClick={onBack}>
            ← {t('patients.back')}
          </Button>
        </div>
        <EmptyState description={t('patients.loading')} />
      </div>
    );
  }

  return (
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <h2 className={VIEW_HEADER_TITLE}>
          {patient.firstName} {patient.lastName}
        </h2>
        <Button type="button" variant="secondary" onClick={onBack}>
          ← {t('patients.back')}
        </Button>
      </div>
      <div id="patient-detail-content">
        <div className={PATIENT_DETAIL_INFO}>
          <h3 className={PATIENT_DETAIL_INFO_H3}>
            {patient.firstName} {patient.lastName}
          </h3>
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
              variant="primary"
              size="small"
              onClick={() => patient.id && onEdit(patient.id)}
            >
              {t('common.edit')}
            </Button>
          </div>
        </div>
        <div className={PATIENT_APPOINTMENTS_SECTION}>
          <div className={SECTION_HEADER}>
            <h3 className={SECTION_HEADER_H3}>{t('patients.appointments')}</h3>
            <Button
              type="button"
              variant="primary"
              size="small"
              onClick={() => setShowAppointmentModal(true)}
            >
              + {t('patients.addAppointment')}
            </Button>
          </div>
          <div className={APPOINTMENTS_LIST}>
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
                  <div
                    key={appointment.id}
                    className={cn(
                      APPOINTMENT_ITEM,
                      isCancelled && 'border-l-4 border-[#dc3545] opacity-70'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className={APPOINTMENT_INFO_STRONG}>{formattedDate}</strong>
                        {isCancelled && (
                          <span className="inline-block rounded-xl bg-[#dc3545] px-3 py-1 text-[0.8rem] font-semibold text-white">
                            {t('appointments.cancelled')}
                          </span>
                        )}
                      </div>
                      <div className={APPOINTMENT_DETAILS}>
                        {t('common.duration')}: {appointment.duration} {t('invoices.min')} |{' '}
                        {t('common.price')}: {appointment.price.toFixed(2)} €
                        {appointment.notes ? ` | ${appointment.notes}` : ''}
                      </div>
                    </div>
                    <div className={APPOINTMENT_ACTIONS}>
                      <Button
                        type="button"
                        variant="danger"
                        size="small"
                        onClick={() => appointment.id && handleDeleteAppointment(appointment.id)}
                      >
                        {t('common.delete')}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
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
            <Button type="button" variant="secondary" size="small" onClick={handleGdprExport}>
              {t('gdpr.patientRights.exportData')}
            </Button>
            <Button
              type="button"
              variant="danger"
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
    </div>
  );
};

export default PatientDetailView;
