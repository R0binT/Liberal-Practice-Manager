jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
  ensureEntitled: jest.fn(),
}));

jest.mock('../../../adapters/calendar/calendar-sync', () => ({
  calendarSyncService: {
    getStatus: jest.fn(),
    saveConfig: jest.fn(),
    syncAppointment: jest.fn(),
    syncUpcoming: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { calendarSyncService } from '../../../adapters/calendar/calendar-sync';
import { ensureUnlocked } from '../../../adapters/security';
import { IPC_CHANNELS } from '../../../config/constants';
import { registerCalendarHandlers } from '../calendar';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerCalendarHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const getStatus = mockedFn(calendarSyncService.getStatus);
const saveConfig = mockedFn(calendarSyncService.saveConfig);
const syncAppointment = mockedFn(calendarSyncService.syncAppointment);
const syncUpcoming = mockedFn(calendarSyncService.syncUpcoming);

describe('calendar IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    getStatus.mockResolvedValue({ enabled: true });
    saveConfig.mockImplementation(() => undefined);
    syncAppointment.mockResolvedValue(undefined);
    syncUpcoming.mockResolvedValue(4);
  });

  it('returns calendar sync status', async () => {
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_GET_STATUS)).resolves.toEqual({
      enabled: true,
    });
  });

  it('saves calendar sync config and returns status', async () => {
    const input = { enabled: true, defaultCalendarId: 'cal-1' };
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_SAVE_CONFIG, input)).resolves.toEqual({
      enabled: true,
    });
    expect(saveConfig).toHaveBeenCalledWith(input);
  });

  it('returns an error response when saving calendar config fails', async () => {
    saveConfig.mockImplementation(() => {
      throw new Error('config failed');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_SAVE_CONFIG, { enabled: false })
    ).resolves.toEqual({ success: false, error: 'config failed' });
  });

  it('syncs one appointment', async () => {
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_APPOINTMENT, 9)).resolves.toEqual({
      success: true,
    });
    expect(syncAppointment).toHaveBeenCalledWith(9);
  });

  it('returns an error response when appointment sync fails', async () => {
    syncAppointment.mockRejectedValue(new Error('appt failed'));
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_APPOINTMENT, 9)).resolves.toEqual({
      success: false,
      error: 'appt failed',
    });
  });

  it('syncs upcoming appointments', async () => {
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_UPCOMING)).resolves.toEqual({
      success: true,
      syncedCount: 4,
    });
  });

  it('returns an error response when upcoming sync fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.CALENDAR_SYNC_UPCOMING)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });
});
