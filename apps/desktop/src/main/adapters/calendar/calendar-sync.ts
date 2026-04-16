import type { BillingSession, CalendarProvider } from '../../../shared/types';
import { persistence } from '../../persistence';
import { logger } from '../../utils/logger';
import { refreshAccessToken } from '../email/oauth2';

interface ProviderConnection {
  provider: CalendarProvider;
  email: string;
  refreshToken: string;
}

type AppointmentForSync = BillingSession & {
  patient: {
    firstName: string;
    lastName: string;
  };
};

function toCalendarProvider(provider: string | undefined): CalendarProvider | null {
  if (provider === 'gmail' || provider === 'microsoft') {
    return provider;
  }
  return null;
}

function getProviderConnection(): ProviderConnection | null {
  const emailConfig = persistence.getEmailOAuth2Config();
  if (!emailConfig) {
    return null;
  }
  const provider = toCalendarProvider(emailConfig.provider);
  if (!provider || emailConfig.authType !== 'oauth2') {
    return null;
  }
  return {
    provider,
    email: emailConfig.email,
    refreshToken: emailConfig.secret,
  };
}

function buildEventPayload(session: AppointmentForSync): {
  subject: string;
  body: string;
  startIso: string;
  endIso: string;
} {
  const start = new Date(session.date);
  const end = new Date(start.getTime() + session.duration * 60_000);
  const patientName = `${session.patient.firstName} ${session.patient.lastName}`.trim();
  return {
    subject: `Appointment - ${patientName}`,
    body: session.notes?.trim() || `Appointment with ${patientName}`,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

async function upsertGoogleEvent(
  accessToken: string,
  session: AppointmentForSync,
  remoteEventId: string | undefined,
  calendarId: string
): Promise<string> {
  const payload = buildEventPayload(session);
  const googlePayload = {
    summary: payload.subject,
    description: payload.body,
    start: { dateTime: payload.startIso, timeZone: 'UTC' },
    end: { dateTime: payload.endIso, timeZone: 'UTC' },
  };
  const baseUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const isUpdate = Boolean(remoteEventId);
  const url = isUpdate ? `${baseUrl}/${encodeURIComponent(remoteEventId as string)}` : baseUrl;
  const response = await fetch(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(googlePayload),
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Google Calendar sync failed (${response.status}): ${message}`);
  }
  const data = (await response.json()) as { id?: string };
  if (!data.id) {
    throw new Error('Google Calendar sync failed: missing event id');
  }
  return data.id;
}

async function upsertMicrosoftEvent(
  accessToken: string,
  session: AppointmentForSync,
  remoteEventId: string | undefined,
  calendarId: string | undefined
): Promise<string> {
  const payload = buildEventPayload(session);
  const graphPayload = {
    subject: payload.subject,
    body: {
      contentType: 'Text',
      content: payload.body,
    },
    start: {
      dateTime: payload.startIso,
      timeZone: 'UTC',
    },
    end: {
      dateTime: payload.endIso,
      timeZone: 'UTC',
    },
  };
  const eventsBase = calendarId?.trim()
    ? `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId.trim())}/events`
    : 'https://graph.microsoft.com/v1.0/me/events';
  const isUpdate = Boolean(remoteEventId);
  const url = isUpdate
    ? `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(remoteEventId as string)}`
    : eventsBase;
  const response = await fetch(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(graphPayload),
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Microsoft Calendar sync failed (${response.status}): ${message}`);
  }
  const data = (await response.json()) as { id?: string };
  if (!data.id) {
    throw new Error('Microsoft Calendar sync failed: missing event id');
  }
  return data.id;
}

async function deleteGoogleEvent(
  accessToken: string,
  remoteEventId: string,
  calendarId: string
): Promise<void> {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(remoteEventId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok && response.status !== 404) {
    const message = await response.text();
    throw new Error(`Google Calendar delete failed (${response.status}): ${message}`);
  }
}

async function deleteMicrosoftEvent(accessToken: string, remoteEventId: string): Promise<void> {
  const url = `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(remoteEventId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok && response.status !== 404) {
    const message = await response.text();
    throw new Error(`Microsoft Calendar delete failed (${response.status}): ${message}`);
  }
}

class CalendarSyncService {
  async getStatus(): Promise<{
    configured: boolean;
    provider?: CalendarProvider;
    accountEmail?: string;
    enabled: boolean;
    defaultCalendarId?: string;
  }> {
    const connection = getProviderConnection();
    const config = persistence.getCalendarSyncConfig();
    if (!connection) {
      return {
        configured: false,
        enabled: config.enabled,
        defaultCalendarId: config.defaultCalendarId,
      };
    }
    return {
      configured: true,
      provider: connection.provider,
      accountEmail: connection.email,
      enabled: config.enabled,
      defaultCalendarId: config.defaultCalendarId,
    };
  }

  saveConfig(config: { enabled: boolean; defaultCalendarId?: string }): void {
    persistence.saveCalendarSyncConfig(config);
  }

  async syncAppointment(appointmentId: number): Promise<void> {
    const connection = getProviderConnection();
    if (!connection) {
      throw new Error('Calendar sync requires a connected Google or Microsoft email account.');
    }
    const config = persistence.getCalendarSyncConfig();
    const session = persistence.getBillingSessionById(appointmentId);
    if (!session || !session.id) {
      throw new Error(`Appointment ${appointmentId} not found.`);
    }
    if (session.cancelled) {
      await this.deleteAppointment(appointmentId);
      return;
    }
    const mapping = persistence.getCalendarEventMapping(appointmentId, connection.provider);
    const { accessToken } = await refreshAccessToken(connection.provider, connection.refreshToken);
    const remoteEventId =
      connection.provider === 'gmail'
        ? await upsertGoogleEvent(
            accessToken,
            session,
            mapping?.remoteEventId,
            config.defaultCalendarId?.trim() || 'primary'
          )
        : await upsertMicrosoftEvent(
            accessToken,
            session,
            mapping?.remoteEventId,
            config.defaultCalendarId?.trim()
          );
    persistence.saveCalendarEventMapping(appointmentId, connection.provider, remoteEventId);
  }

  async deleteAppointment(appointmentId: number): Promise<void> {
    const connection = getProviderConnection();
    if (!connection) {
      return;
    }
    const config = persistence.getCalendarSyncConfig();
    const mapping = persistence.getCalendarEventMapping(appointmentId, connection.provider);
    if (!mapping) {
      return;
    }
    const { accessToken } = await refreshAccessToken(connection.provider, connection.refreshToken);
    if (connection.provider === 'gmail') {
      await deleteGoogleEvent(
        accessToken,
        mapping.remoteEventId,
        config.defaultCalendarId?.trim() || 'primary'
      );
    } else {
      await deleteMicrosoftEvent(accessToken, mapping.remoteEventId);
    }
    persistence.deleteCalendarEventMapping(appointmentId, connection.provider);
  }

  async syncUpcoming(): Promise<number> {
    const now = Date.now();
    const today = new Date();
    const dateFrom = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const pageSize = 100;
    let syncedCount = 0;
    let page = 0;
    let totalCount = 0;
    for (;;) {
      const pageResult = persistence.listBillingSessionsPage({
        patientNameQuery: '',
        dateFrom,
        dateTo: '',
        page,
        pageSize,
      });
      totalCount = pageResult.totalCount;
      for (const session of pageResult.sessions) {
        if (!session.id) {
          continue;
        }
        if (session.cancelled) {
          continue;
        }
        if (new Date(session.date).getTime() < now) {
          continue;
        }
        await this.syncAppointment(session.id);
        syncedCount += 1;
      }
      if (pageResult.sessions.length === 0 || (page + 1) * pageSize >= totalCount) {
        break;
      }
      page += 1;
    }
    return syncedCount;
  }

  async syncAfterAppointmentMutation(
    appointmentId: number,
    operation: 'upsert' | 'delete'
  ): Promise<void> {
    const config = persistence.getCalendarSyncConfig();
    if (!config.enabled) {
      return;
    }
    try {
      if (operation === 'delete') {
        await this.deleteAppointment(appointmentId);
        return;
      }
      await this.syncAppointment(appointmentId);
    } catch (error) {
      logger.warn('Calendar auto-sync failed', { appointmentId, operation, error });
    }
  }
}

export const calendarSyncService = new CalendarSyncService();
