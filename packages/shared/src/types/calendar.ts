export type CalendarProvider = 'gmail' | 'microsoft';

export interface CalendarSyncConfig {
  enabled: boolean;
  defaultCalendarId?: string;
}

export interface CalendarSyncStatus {
  configured: boolean;
  provider?: CalendarProvider;
  accountEmail?: string;
  enabled: boolean;
  defaultCalendarId?: string;
}

export interface CalendarSyncResult {
  success: boolean;
  syncedCount?: number;
  error?: string;
}
