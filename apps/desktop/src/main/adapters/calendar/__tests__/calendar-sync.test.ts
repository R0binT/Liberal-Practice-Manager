import type { BillingSession, Patient } from '../../../../shared/types';
import { persistence } from '../../../persistence';
import { logger } from '../../../utils/logger';
import { refreshAccessToken } from '../../email/oauth2';
import { calendarSyncService } from '../calendar-sync';

jest.mock('../../../persistence', () => ({
  persistence: {
    getEmailOAuth2Config: jest.fn(),
    getCalendarSyncConfig: jest.fn(),
    saveCalendarSyncConfig: jest.fn(),
    getBillingSessionById: jest.fn(),
    getCalendarEventMapping: jest.fn(),
    saveCalendarEventMapping: jest.fn(),
    deleteCalendarEventMapping: jest.fn(),
    listBillingSessionsPage: jest.fn(),
  },
}));

jest.mock('../../email/oauth2', () => ({
  refreshAccessToken: jest.fn(),
}));

jest.mock('../../../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const persistenceMock = jest.mocked(persistence);
const refreshMock = jest.mocked(refreshAccessToken);
const loggerMock = jest.mocked(logger);

type EmailConfig = {
  provider: string;
  authType: 'oauth2' | 'appPassword';
  email: string;
  secret: string;
};

const pageSession = (
  overrides: Partial<BillingSession> = {}
): BillingSession & { patient: Patient } => ({
  patientId: 9,
  date: '2099-06-01T10:00:00.000Z',
  duration: 30,
  price: 60,
  patient: { id: 9, firstName: 'Ada', lastName: 'Lovelace' },
  ...overrides,
});

const session = (
  overrides: Partial<BillingSession> & {
    patient?: { firstName: string; lastName: string };
  } = {}
): BillingSession & { patient: { firstName: string; lastName: string } } => ({
  id: 4,
  patientId: 9,
  date: '2099-01-01T10:00:00.000Z',
  duration: 30,
  price: 60,
  notes: '  Bring notes  ',
  patient: { firstName: ' Ada ', lastName: ' Lovelace ' },
  ...overrides,
});

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    json: async () => body,
  }) as Response;

const requests: { url: string; method: string; body?: string }[] = [];

const installFetch = (status: number, body: unknown): void => {
  global.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      ...(typeof init?.body === 'string' ? { body: init.body } : {}),
    });
    return jsonResponse(status, body);
  }) as typeof fetch;
};

describe('calendarSyncService', () => {
  beforeEach(() => {
    requests.length = 0;
    refreshMock.mockReset();
    loggerMock.warn.mockReset();
    persistenceMock.getEmailOAuth2Config.mockReset();
    persistenceMock.getCalendarSyncConfig.mockReset();
    persistenceMock.saveCalendarSyncConfig.mockReset();
    persistenceMock.getBillingSessionById.mockReset();
    persistenceMock.getCalendarEventMapping.mockReset();
    persistenceMock.saveCalendarEventMapping.mockReset();
    persistenceMock.deleteCalendarEventMapping.mockReset();
    persistenceMock.listBillingSessionsPage.mockReset();
    refreshMock.mockResolvedValue({ accessToken: 'token', expiresAt: 1 });
    persistenceMock.getCalendarSyncConfig.mockReturnValue({
      enabled: true,
      defaultCalendarId: '  my-cal  ',
    });
    persistenceMock.getCalendarEventMapping.mockReturnValue(undefined);
  });

  it('reports status from the connected mailbox and saves settings', async () => {
    persistenceMock.getEmailOAuth2Config.mockReturnValue(null);
    await expect(calendarSyncService.getStatus()).resolves.toEqual({
      configured: false,
      enabled: true,
      defaultCalendarId: '  my-cal  ',
    });
    const yahoo: EmailConfig = {
      provider: 'yahoo',
      authType: 'oauth2',
      email: 'a@yahoo.com',
      secret: 's',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(yahoo);
    await expect(calendarSyncService.getStatus()).resolves.toMatchObject({ configured: false });
    const password: EmailConfig = {
      provider: 'gmail',
      authType: 'appPassword',
      email: 'a@gmail.com',
      secret: 's',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(password);
    await expect(calendarSyncService.getStatus()).resolves.toMatchObject({ configured: false });
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    await expect(calendarSyncService.getStatus()).resolves.toEqual({
      configured: true,
      provider: 'gmail',
      accountEmail: 'ada@gmail.com',
      enabled: true,
      defaultCalendarId: '  my-cal  ',
    });
    calendarSyncService.saveConfig({ enabled: false });
    expect(persistenceMock.saveCalendarSyncConfig).toHaveBeenCalledWith({ enabled: false });
  });

  it('creates and updates Google and Microsoft events', async () => {
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    persistenceMock.getBillingSessionById.mockReturnValue(session());
    persistenceMock.getCalendarSyncConfig.mockReturnValue({
      enabled: true,
      defaultCalendarId: '   ',
    });
    installFetch(200, { id: 'evt-1' });
    await calendarSyncService.syncAppointment(4);
    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    });
    expect(requests[0]?.body).toContain('Bring notes');
    expect(persistenceMock.saveCalendarEventMapping).toHaveBeenCalledWith(4, 'gmail', 'evt-1');

    persistenceMock.getCalendarSyncConfig.mockReturnValue({
      enabled: true,
      defaultCalendarId: '  my-cal  ',
    });
    persistenceMock.getCalendarEventMapping.mockReturnValue({
      remoteEventId: 'evt-1',
      syncedAt: '2026-01-01T00:00:00.000Z',
    });
    persistenceMock.getBillingSessionById.mockReturnValue(session({ notes: '   ' }));
    await calendarSyncService.syncAppointment(4);
    expect(requests[1]?.method).toBe('PATCH');
    expect(requests[1]?.url).toContain('/events/evt-1');
    expect(requests[1]?.body).toContain('Appointment with Ada   Lovelace');

    const microsoft: EmailConfig = {
      provider: 'microsoft',
      authType: 'oauth2',
      email: 'ada@outlook.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(microsoft);
    persistenceMock.getCalendarEventMapping.mockReturnValue(undefined);
    persistenceMock.getCalendarSyncConfig.mockReturnValue({ enabled: true });
    persistenceMock.getBillingSessionById.mockReturnValue(session({ notes: undefined }));
    await calendarSyncService.syncAppointment(4);
    expect(requests[2]?.url).toBe('https://graph.microsoft.com/v1.0/me/events');
    expect(requests[2]?.method).toBe('POST');

    persistenceMock.getCalendarSyncConfig.mockReturnValue({
      enabled: true,
      defaultCalendarId: '  cal-9  ',
    });
    persistenceMock.getCalendarEventMapping.mockReturnValue({
      remoteEventId: 'ms-1',
      syncedAt: '2026-01-01T00:00:00.000Z',
    });
    await calendarSyncService.syncAppointment(4);
    expect(requests[3]?.method).toBe('PATCH');
    expect(requests[3]?.url).toBe('https://graph.microsoft.com/v1.0/me/events/ms-1');
  });

  it('rejects missing appointments and failed calendar responses', async () => {
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow('connected Google');
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    persistenceMock.getBillingSessionById.mockReturnValue(undefined);
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow('not found');
    persistenceMock.getBillingSessionById.mockReturnValue(session({ id: undefined }));
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow('not found');
    persistenceMock.getBillingSessionById.mockReturnValue(session());
    installFetch(500, 'nope');
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow(
      'Google Calendar sync failed (500)'
    );
    installFetch(200, {});
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow('missing event id');
    const microsoft: EmailConfig = {
      provider: 'microsoft',
      authType: 'oauth2',
      email: 'ada@outlook.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(microsoft);
    persistenceMock.getCalendarSyncConfig.mockReturnValue({
      enabled: true,
      defaultCalendarId: '   ',
    });
    installFetch(502, 'graph');
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow(
      'Microsoft Calendar sync failed (502)'
    );
    installFetch(200, {});
    await expect(calendarSyncService.syncAppointment(4)).rejects.toThrow('missing event id');
  });

  it('deletes remote events and ignores a missing connection or mapping', async () => {
    await expect(calendarSyncService.deleteAppointment(4)).resolves.toBeUndefined();
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    await expect(calendarSyncService.deleteAppointment(4)).resolves.toBeUndefined();
    persistenceMock.getCalendarEventMapping.mockReturnValue({
      remoteEventId: 'evt-1',
      syncedAt: '2026-01-01T00:00:00.000Z',
    });
    persistenceMock.getCalendarSyncConfig.mockReturnValue({ enabled: true });
    installFetch(404, '');
    await calendarSyncService.deleteAppointment(4);
    expect(requests[0]?.method).toBe('DELETE');
    expect(requests[0]?.url).toContain('/calendars/primary/events/evt-1');
    expect(persistenceMock.deleteCalendarEventMapping).toHaveBeenCalledWith(4, 'gmail');

    installFetch(500, 'gone');
    await expect(calendarSyncService.deleteAppointment(4)).rejects.toThrow(
      'Google Calendar delete failed (500)'
    );
    const microsoft: EmailConfig = {
      provider: 'microsoft',
      authType: 'oauth2',
      email: 'ada@outlook.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(microsoft);
    installFetch(404, '');
    await calendarSyncService.deleteAppointment(4);
    expect(requests[requests.length - 1]?.url).toContain('graph.microsoft.com');
    installFetch(500, 'no');
    await expect(calendarSyncService.deleteAppointment(4)).rejects.toThrow(
      'Microsoft Calendar delete failed (500)'
    );
  });

  it('removes a cancelled appointment instead of updating it', async () => {
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    persistenceMock.getBillingSessionById.mockReturnValue(session({ cancelled: true }));
    persistenceMock.getCalendarEventMapping.mockReturnValue({
      remoteEventId: 'evt-1',
      syncedAt: '2026-01-01T00:00:00.000Z',
    });
    persistenceMock.getCalendarSyncConfig.mockReturnValue({ enabled: true, defaultCalendarId: '' });
    installFetch(204, '');
    await calendarSyncService.syncAppointment(4);
    expect(requests[0]?.method).toBe('DELETE');
  });

  it('syncs future pages and skips past, cancelled, and incomplete rows', async () => {
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    persistenceMock.getBillingSessionById.mockImplementation(id => session({ id }));
    const past = '2000-01-01T00:00:00.000Z';
    const future = '2099-06-01T10:00:00.000Z';
    persistenceMock.listBillingSessionsPage
      .mockReturnValueOnce({
        sessions: [
          pageSession({ id: undefined, date: future }),
          pageSession({ id: 1, cancelled: true, date: future }),
          pageSession({ id: 2, date: past }),
          pageSession({ id: 3, date: future }),
        ],
        totalCount: 250,
      })
      .mockReturnValueOnce({ sessions: [], totalCount: 250 })
      .mockReturnValueOnce({
        sessions: [pageSession({ id: 8, date: future })],
        totalCount: 1,
      });
    installFetch(200, { id: 'evt' });
    await expect(calendarSyncService.syncUpcoming()).resolves.toBe(1);
    await expect(calendarSyncService.syncUpcoming()).resolves.toBe(1);
    expect(persistenceMock.saveCalendarEventMapping).toHaveBeenCalledTimes(2);
  });

  it('auto-syncs only while the feature is enabled and keeps failures local', async () => {
    persistenceMock.getCalendarSyncConfig.mockReturnValue({ enabled: false });
    await calendarSyncService.syncAfterAppointmentMutation(4, 'delete');
    expect(persistenceMock.getEmailOAuth2Config).not.toHaveBeenCalled();

    persistenceMock.getCalendarSyncConfig.mockReturnValue({ enabled: true });
    persistenceMock.getEmailOAuth2Config.mockReturnValue(null);
    await calendarSyncService.syncAfterAppointmentMutation(4, 'delete');
    persistenceMock.getBillingSessionById.mockReturnValue(undefined);
    const gmail: EmailConfig = {
      provider: 'gmail',
      authType: 'oauth2',
      email: 'ada@gmail.com',
      secret: 'refresh',
    };
    persistenceMock.getEmailOAuth2Config.mockReturnValue(gmail);
    await calendarSyncService.syncAfterAppointmentMutation(4, 'upsert');
    expect(loggerMock.warn).toHaveBeenCalledWith(
      'Calendar auto-sync failed',
      expect.objectContaining({ appointmentId: 4, operation: 'upsert' })
    );
  });
});
