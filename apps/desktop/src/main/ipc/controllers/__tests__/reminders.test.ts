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
}));

jest.mock('../../../composition/reminder-use-cases-instance', () => ({
  reminderUseCases: {
    listReminderRules: jest.fn(),
    processDueReminders: jest.fn(),
    ensureDefaultReminderRules: jest.fn(),
    updateReminderRule: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { ensureUnlocked } from '../../../adapters/security';
import { reminderUseCases } from '../../../composition/reminder-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerReminderHandlers } from '../reminders';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerReminderHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const listReminderRules = mockedFn(reminderUseCases.listReminderRules);
const processDueReminders = mockedFn(reminderUseCases.processDueReminders);
const ensureDefaultReminderRules = mockedFn(reminderUseCases.ensureDefaultReminderRules);
const updateReminderRule = mockedFn(reminderUseCases.updateReminderRule);

describe('reminder IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    listReminderRules.mockReturnValue([{ id: 1 }]);
    processDueReminders.mockResolvedValue({ scannedTasks: 2, sentCount: 1, failedCount: 0 });
    ensureDefaultReminderRules.mockReturnValue([{ id: 1 }]);
    updateReminderRule.mockReturnValue({ id: 1, isEnabled: false });
  });

  it('lists reminder rules', async () => {
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_LIST_RULES)).resolves.toEqual([{ id: 1 }]);
  });

  it('rethrows when listing reminder rules fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_LIST_RULES)).rejects.toThrow('locked');
  });

  it('processes due reminders', async () => {
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_PROCESS_DUE)).resolves.toEqual({
      scannedTasks: 2,
      sentCount: 1,
      failedCount: 0,
    });
    const processedAt = processDueReminders.mock.calls[0]?.[0];
    expect(typeof processedAt).toBe('string');
  });

  it('rethrows when processing due reminders fails', async () => {
    processDueReminders.mockRejectedValue(new Error('due failed'));
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_PROCESS_DUE)).rejects.toThrow('due failed');
  });

  it('ensures default reminder rules', async () => {
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_ENSURE_DEFAULTS)).resolves.toEqual([
      { id: 1 },
    ]);
  });

  it('updates a reminder rule', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.REMINDERS_UPDATE_RULE, 3, { isEnabled: false })
    ).resolves.toEqual({ id: 1, isEnabled: false });
    expect(updateReminderRule).toHaveBeenCalledWith(3, { isEnabled: false });
  });
});
