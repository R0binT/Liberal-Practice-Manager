import type {
  CalendarSyncConfig,
  CalendarSyncResult,
  CalendarSyncStatus,
} from '../../shared/types';

export const getCalendarSyncStatus = async (): Promise<CalendarSyncStatus> =>
  window.electronAPI.calendarSync.getStatus();

export const saveCalendarSyncConfig = async (
  config: CalendarSyncConfig
): Promise<CalendarSyncStatus> => window.electronAPI.calendarSync.saveConfig(config);

export const syncUpcomingCalendarAppointments = async (): Promise<CalendarSyncResult> =>
  window.electronAPI.calendarSync.syncUpcoming();

export const syncCalendarAppointment = async (appointmentId: number): Promise<CalendarSyncResult> =>
  window.electronAPI.calendarSync.syncAppointment(appointmentId);
