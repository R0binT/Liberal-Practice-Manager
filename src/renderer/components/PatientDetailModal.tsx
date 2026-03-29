import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { Patient, BillingSession } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { EmptyState, Modal } from './shared';

interface PatientDetailModalProps {
  patientId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenFullProfile?: (id: number) => void;
}

const PatientDetailModal: React.FC<PatientDetailModalProps> = ({
  patientId,
  isOpen,
  onClose,
  onOpenFullProfile,
}) => {
  const { t } = useTranslation();
  const { showError } = useNotificationContext();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<BillingSession[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !patientId) return;
    setLoading(true);
    setPatient(null);
    setAppointments([]);
    const loadPatientAndAppointments = async () => {
      try {
        const [loadedPatient, loadedAppointments] = await Promise.all([
          window.electronAPI.patients.getById(patientId),
          window.electronAPI.billing.getByPatient(patientId),
        ]);
        setPatient(loadedPatient ?? null);
        setAppointments(loadedAppointments ?? []);
      } catch (error) {
        console.error('Error loading patient:', error);
        showError(t('patients.loadError'));
      } finally {
        setLoading(false);
      }
    };
    void loadPatientAndAppointments();
  }, [isOpen, patientId, showError, t]);

  const handleOpenFullProfile = () => {
    if (patient?.id && onOpenFullProfile) {
      onClose();
      onOpenFullProfile(patient.id);
    }
  };

  const title = patient ? `${patient.firstName} ${patient.lastName}` : t('patients.detailsTitle');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="700px"
      footer={
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
          {patient?.id && onOpenFullProfile && (
            <button type="button" className="btn btn-primary" onClick={handleOpenFullProfile}>
              {t('patients.viewPatient')}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      }
    >
      {loading ? (
        <EmptyState variant="inline" description={t('patients.loading')} />
      ) : patient ? (
        <div id="patient-detail-modal-content">
          <div className="patient-detail-info" style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>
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
                <strong>{t('patients.socialSecurityNumber')}:</strong>{' '}
                {patient.socialSecurityNumber}
              </p>
            )}
            {patient.notes && (
              <p>
                <strong>{t('patients.notes')}:</strong> {patient.notes}
              </p>
            )}
          </div>
          <div className="patient-appointments-section">
            <h3>{t('patients.appointments')}</h3>
            <div className="appointments-list">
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
                      className="appointment-item"
                      style={isCancelled ? { opacity: 0.7, borderLeft: '4px solid #dc3545' } : {}}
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
                          <strong>{formattedDate}</strong>
                          {isCancelled && (
                            <span
                              className="payment-status-badge"
                              style={{ backgroundColor: '#dc3545', color: 'white' }}
                            >
                              {t('appointments.cancelled')}
                            </span>
                          )}
                        </div>
                        <div className="appointment-details">
                          {t('common.duration')}: {appointment.duration} {t('invoices.min')} |{' '}
                          {t('common.price')}: {appointment.price.toFixed(2)} €
                          {appointment.notes ? ` | ${appointment.notes}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        !loading && <EmptyState variant="inline" description={t('patients.loadError')} />
      )}
    </Modal>
  );
};

export default PatientDetailModal;
