import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { listBillingSessionsPage } from '@/application-client/billing-client';
import { getPatientById } from '@/application-client/patients-client';
import { pageLayoutSx } from '@/lib/layout-sx';

import { PaymentStatus, type BillingSession, type Patient } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Badge, EmptyState, Modal } from './shared';

const PATIENT_MODAL_APPOINTMENTS_PAGE_SIZE = 100;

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
  const [appointmentsTotalCount, setAppointmentsTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !patientId) return;
    setLoading(true);
    setPatient(null);
    setAppointments([]);
    setAppointmentsTotalCount(0);
    const loadPatientAndAppointments = async () => {
      try {
        const [loadedPatient, appointmentsPageResult] = await Promise.all([
          getPatientById(patientId),
          listBillingSessionsPage({
            patientId,
            patientNameQuery: '',
            dateFrom: '',
            dateTo: '',
            page: 0,
            pageSize: PATIENT_MODAL_APPOINTMENTS_PAGE_SIZE,
          }),
        ]);
        setPatient(loadedPatient ?? null);
        setAppointments(
          appointmentsPageResult.sessions.map(
            ({ patient: _patient, ...session }) => session as BillingSession
          )
        );
        setAppointmentsTotalCount(appointmentsPageResult.totalCount);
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
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {patient?.id && onOpenFullProfile && (
            <Button
              type="button"
              variant="contained"
              color="primary"
              onClick={handleOpenFullProfile}
            >
              {t('patients.viewPatient')}
            </Button>
          )}
          <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </Box>
      }
    >
      {loading ? (
        <EmptyState variant="inline" description={t('patients.loading')} />
      ) : patient ? (
        <div id="patient-detail-modal-content">
          <Box sx={[pageLayoutSx.patientDetailInfo, { mb: 3 }]}>
            <Typography component="h3" sx={[pageLayoutSx.patientDetailInfoH3, { mt: 0 }]}>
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
                <strong>{t('patients.socialSecurityNumber')}:</strong>{' '}
                {patient.socialSecurityNumber}
              </p>
            )}
            {patient.notes && (
              <p>
                <strong>{t('patients.notes')}:</strong> {patient.notes}
              </p>
            )}
          </Box>
          <Box sx={pageLayoutSx.patientAppointmentsSection}>
            <Typography component="h3" sx={pageLayoutSx.patientDetailInfoH3}>
              {t('patients.appointments')}
            </Typography>
            {appointmentsTotalCount > appointments.length ? (
              <Typography
                variant="caption"
                color="text.secondary"
                component="p"
                sx={{ mt: 0.5, mb: 1 }}
              >
                {t('patients.appointmentsModalPartial', {
                  shown: appointments.length,
                  total: appointmentsTotalCount,
                })}
              </Typography>
            ) : null}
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
                          opacity: 0.7,
                        },
                      ]}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box
                          sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}
                        >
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
                        <Box component="div" sx={pageLayoutSx.appointmentDetails}>
                          {t('common.duration')}: {appointment.duration} {t('invoices.min')} |{' '}
                          {t('common.price')}: {appointment.price.toFixed(2)} €
                          {appointment.notes ? ` | ${appointment.notes}` : ''}
                        </Box>
                      </Box>
                    </Box>
                  );
                })
              )}
            </Box>
          </Box>
        </div>
      ) : (
        !loading && <EmptyState variant="inline" description={t('patients.loadError')} />
      )}
    </Modal>
  );
};

export default PatientDetailModal;
