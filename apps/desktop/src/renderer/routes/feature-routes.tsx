import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import AppointmentsView from '@/components/AppointmentsView';
import EmailConfigView from '@/components/EmailConfigView';
import PatientFormView from '@/components/PatientFormView';
import PatientsView from '@/components/PatientsView';
import PractitionerView from '@/components/PractitionerView';
import { useAppShell } from '@/contexts/AppShellContext';
import { lazyView } from '@/lib/lazy-view';

const PatientDetailView = lazyView(() => import('@/components/PatientDetailView'));
const BillingView = lazyView(() => import('@/components/BillingView'));
const QuotesView = lazyView(() => import('@/components/QuotesView'));
const QuotesHistoryView = lazyView(() => import('@/components/QuotesHistoryView'));
const InvoiceHistoryView = lazyView(() => import('@/components/InvoiceHistoryView'));
const MonthlyRevenueView = lazyView(() => import('@/components/MonthlyRevenueView'));
const SettingsView = lazyView(() => import('@/components/SettingsView'));
const SecurityView = lazyView(() => import('@/components/SecurityView'));
const BackupRestoreView = lazyView(() => import('@/components/BackupRestoreView'));
const GdprView = lazyView(() => import('@/components/GdprView'));

const RouteSuspense: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  return (
    <Suspense
      fallback={
        <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'background.default' }}>
          <Typography color="text.secondary">{t('common.loading')}</Typography>
        </Box>
      }
    >
      {children}
    </Suspense>
  );
};

export const PatientsRoute: React.FC = () => {
  const { patients, loadPatients, navigateToPatientDetail, openPatientModal } = useAppShell();
  return (
    <PatientsView
      patients={[...patients]}
      onRefresh={loadPatients}
      onNewPatient={() => openPatientModal(null)}
      onViewPatient={id => navigateToPatientDetail(id)}
      onEditPatient={id => openPatientModal(id)}
    />
  );
};

export const PatientDetailRoute: React.FC = () => {
  const { patientId } = useParams();
  const parsed = patientId ? Number(patientId) : NaN;
  const id = Number.isFinite(parsed) ? parsed : null;
  const navigate = useNavigate();
  const { openPatientModal, refreshDetailKey } = useAppShell();
  return (
    <RouteSuspense>
      <PatientDetailView
        patientId={id}
        refreshDetailKey={refreshDetailKey}
        onBack={() => navigate(-1)}
        onEdit={(pid: number) => openPatientModal(pid)}
      />
    </RouteSuspense>
  );
};

export const AppointmentsRoute: React.FC = () => (
  <RouteSuspense>
    <AppointmentsView />
  </RouteSuspense>
);

export const BillingRoute: React.FC = () => {
  const { patients, loadPatients } = useAppShell();
  return (
    <RouteSuspense>
      <BillingView patients={[...patients]} onRefreshPatients={loadPatients} />
    </RouteSuspense>
  );
};

export const QuotesRoute: React.FC = () => {
  const { patients, loadPatients } = useAppShell();
  return (
    <RouteSuspense>
      <QuotesView patients={[...patients]} onRefreshPatients={loadPatients} />
    </RouteSuspense>
  );
};

export const QuotesHistoryRoute: React.FC = () => {
  const { navigateToPatientDetail } = useAppShell();
  return (
    <RouteSuspense>
      <QuotesHistoryView onViewPatient={pid => navigateToPatientDetail(pid)} />
    </RouteSuspense>
  );
};

export const InvoiceHistoryRoute: React.FC = () => {
  const { navigateToPatientDetail } = useAppShell();
  return (
    <RouteSuspense>
      <InvoiceHistoryView onViewPatient={pid => navigateToPatientDetail(pid)} />
    </RouteSuspense>
  );
};

export const MonthlyRevenueRoute: React.FC = () => {
  const { navigateToPatientDetail } = useAppShell();
  return (
    <RouteSuspense>
      <MonthlyRevenueView onViewPatient={pid => navigateToPatientDetail(pid)} />
    </RouteSuspense>
  );
};

export const PractitionerRoute: React.FC = () => (
  <RouteSuspense>
    <PractitionerView />
  </RouteSuspense>
);

export const EmailConfigRoute: React.FC = () => (
  <RouteSuspense>
    <EmailConfigView />
  </RouteSuspense>
);

export const SettingsRoute: React.FC = () => {
  const { loadPatients } = useAppShell();
  return (
    <RouteSuspense>
      <SettingsView onRefreshPatients={loadPatients} />
    </RouteSuspense>
  );
};

export const SecurityRoute: React.FC = () => {
  const { loadPatients } = useAppShell();
  return (
    <RouteSuspense>
      <SecurityView onRefreshPatients={loadPatients} />
    </RouteSuspense>
  );
};

export const BackupRestoreRoute: React.FC = () => {
  const { loadPatients } = useAppShell();
  return (
    <RouteSuspense>
      <BackupRestoreView onRefreshPatients={loadPatients} />
    </RouteSuspense>
  );
};

export const GdprRoute: React.FC = () => (
  <RouteSuspense>
    <GdprView />
  </RouteSuspense>
);

export const PatientFormPortal: React.FC = () => {
  const { editingPatientId, patientModalOpen, closePatientModal, onPatientFormSaved } =
    useAppShell();
  return (
    <PatientFormView
      patientId={editingPatientId}
      isOpen={patientModalOpen}
      onSave={onPatientFormSaved}
      onClose={closePatientModal}
    />
  );
};
