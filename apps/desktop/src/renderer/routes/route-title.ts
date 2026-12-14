import { ViewName } from '../../shared/types/common';

import { pathToView } from './path-utils';

export const getRouteTitleKey = (pathname: string): string => {
  const view = pathToView(pathname);
  switch (view) {
    case ViewName.PATIENTS:
      return 'navigation.patients';
    case ViewName.PATIENT_DETAIL:
      return 'navigation.patients';
    case ViewName.APPOINTMENTS:
      return 'navigation.appointments';
    case ViewName.BILLING:
      return 'navigation.billing';
    case ViewName.INVOICE_HISTORY:
      return 'navigation.invoiceHistory';
    case ViewName.MONTHLY_REVENUE:
      return 'navigation.monthlyRevenue';
    case ViewName.QUOTES:
      return 'navigation.quotes';
    case ViewName.QUOTES_HISTORY:
      return 'navigation.quotesHistory';
    case ViewName.PRACTITIONER:
      return 'navigation.profile';
    case ViewName.EMAIL_CONFIG:
      return 'navigation.emailConfig';
    case ViewName.REMINDERS:
      return 'navigation.reminders';
    case ViewName.SETTINGS:
      return 'navigation.settings';
    case ViewName.SECURITY:
      return 'navigation.security';
    case ViewName.BACKUP_RESTORE:
      return 'navigation.backupRestore';
    case ViewName.GDPR:
      return 'navigation.gdpr';
    default:
      return 'navigation.patients';
  }
};
