import { BillingUseCases, type CalendarSyncPort } from '@practice-manager/application';

import { calendarSyncService } from '../adapters/calendar/calendar-sync';
import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

const calendarSyncPort: CalendarSyncPort = {
  syncAfterAppointmentMutation: (appointmentId, operation) =>
    calendarSyncService.syncAfterAppointmentMutation(appointmentId, operation),
};

export const billingUseCases = new BillingUseCases(persistence, auditPort, calendarSyncPort);
