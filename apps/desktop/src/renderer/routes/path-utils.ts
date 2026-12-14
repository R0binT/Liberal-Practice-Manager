import { ViewName } from '../../shared/types/common';

/**
 * Hash-router paths (no hash prefix; React Router pathname only).
 */
export const APP_ROUTES = {
  patients: '/patients',
  patientDetail: (patientId: number): string => `/patients/${patientId}`,
  appointments: '/appointments',
  billing: '/billing',
  quotes: '/quotes',
  quotesHistory: '/quotes-history',
  invoiceHistory: '/invoice-history',
  monthlyRevenue: '/monthly-revenue',
  practitioner: '/practitioner',
  emailConfig: '/email-config',
  reminders: '/reminders',
  settings: '/settings',
  security: '/security',
  backupRestore: '/backup-restore',
  gdpr: '/gdpr',
} as const;

const normalizePathname = (pathname: string): string => {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
};

export const pathToView = (pathname: string): ViewName => {
  const normalized = normalizePathname(pathname);
  if (normalized === APP_ROUTES.patients) {
    return ViewName.PATIENTS;
  }
  const detailMatch = /^\/patients\/(\d+)$/.exec(normalized);
  if (detailMatch) {
    return ViewName.PATIENT_DETAIL;
  }
  const map: Record<string, ViewName> = {
    [APP_ROUTES.appointments]: ViewName.APPOINTMENTS,
    [APP_ROUTES.billing]: ViewName.BILLING,
    [APP_ROUTES.quotes]: ViewName.QUOTES,
    [APP_ROUTES.quotesHistory]: ViewName.QUOTES_HISTORY,
    [APP_ROUTES.invoiceHistory]: ViewName.INVOICE_HISTORY,
    [APP_ROUTES.monthlyRevenue]: ViewName.MONTHLY_REVENUE,
    [APP_ROUTES.practitioner]: ViewName.PRACTITIONER,
    [APP_ROUTES.emailConfig]: ViewName.EMAIL_CONFIG,
    [APP_ROUTES.reminders]: ViewName.REMINDERS,
    [APP_ROUTES.settings]: ViewName.SETTINGS,
    [APP_ROUTES.security]: ViewName.SECURITY,
    [APP_ROUTES.backupRestore]: ViewName.BACKUP_RESTORE,
    [APP_ROUTES.gdpr]: ViewName.GDPR,
  };
  return map[normalized] ?? ViewName.PATIENTS;
};

export const pathForView = (view: ViewName): string => {
  switch (view) {
    case ViewName.PATIENTS:
    case ViewName.PATIENT_DETAIL:
      return APP_ROUTES.patients;
    case ViewName.APPOINTMENTS:
      return APP_ROUTES.appointments;
    case ViewName.BILLING:
      return APP_ROUTES.billing;
    case ViewName.QUOTES:
      return APP_ROUTES.quotes;
    case ViewName.QUOTES_HISTORY:
      return APP_ROUTES.quotesHistory;
    case ViewName.INVOICE_HISTORY:
      return APP_ROUTES.invoiceHistory;
    case ViewName.MONTHLY_REVENUE:
      return APP_ROUTES.monthlyRevenue;
    case ViewName.PRACTITIONER:
      return APP_ROUTES.practitioner;
    case ViewName.EMAIL_CONFIG:
      return APP_ROUTES.emailConfig;
    case ViewName.REMINDERS:
      return APP_ROUTES.reminders;
    case ViewName.SETTINGS:
      return APP_ROUTES.settings;
    case ViewName.SECURITY:
      return APP_ROUTES.security;
    case ViewName.BACKUP_RESTORE:
      return APP_ROUTES.backupRestore;
    case ViewName.GDPR:
      return APP_ROUTES.gdpr;
    default:
      return APP_ROUTES.patients;
  }
};
