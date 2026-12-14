import { createHashRouter, Navigate } from 'react-router-dom';

import { AppErrorBoundary } from '@/components/AppErrorBoundary';
import { AuthenticatedLayout } from '@/layout/authenticated-layout';
import { CommercialAccessOutlet } from '@/routes/commercial-access-outlet';
import {
  AppointmentsRoute,
  BackupRestoreRoute,
  BillingRoute,
  EmailConfigRoute,
  RemindersRoute,
  GdprRoute,
  InvoiceHistoryRoute,
  MonthlyRevenueRoute,
  PatientDetailRoute,
  PatientsRoute,
  PractitionerRoute,
  QuotesHistoryRoute,
  QuotesRoute,
  SecurityRoute,
  SettingsRoute,
} from '@/routes/feature-routes';

export const appRouter = createHashRouter([
  {
    path: '/',
    element: <AuthenticatedLayout />,
    children: [
      { index: true, element: <Navigate to="patients" replace /> },
      {
        element: (
          <AppErrorBoundary>
            <CommercialAccessOutlet />
          </AppErrorBoundary>
        ),
        children: [
          { path: 'patients', element: <PatientsRoute /> },
          { path: 'patients/:patientId', element: <PatientDetailRoute /> },
          { path: 'appointments', element: <AppointmentsRoute /> },
          { path: 'billing', element: <BillingRoute /> },
          { path: 'quotes', element: <QuotesRoute /> },
          { path: 'quotes-history', element: <QuotesHistoryRoute /> },
          { path: 'invoice-history', element: <InvoiceHistoryRoute /> },
          { path: 'monthly-revenue', element: <MonthlyRevenueRoute /> },
          { path: 'practitioner', element: <PractitionerRoute /> },
          { path: 'email-config', element: <EmailConfigRoute /> },
          { path: 'reminders', element: <RemindersRoute /> },
          { path: 'settings', element: <SettingsRoute /> },
          { path: 'security', element: <SecurityRoute /> },
          { path: 'backup-restore', element: <BackupRestoreRoute /> },
          { path: 'gdpr', element: <GdprRoute /> },
          { path: '*', element: <Navigate to="/patients" replace /> },
        ],
      },
    ],
  },
]);
