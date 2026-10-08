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

describe('reminder IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    listReminderRules.mockReturnValue([{ id: 1 }]);
    processDueReminders.mockResolvedValue({ processed: 2 });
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
      processed: 2,
    });
    const processedAt = processDueReminders.mock.calls[0]?.[0];
    expect(typeof processedAt).toBe('string');
  });

  it('rethrows when processing due reminders fails', async () => {
    processDueReminders.mockRejectedValue(new Error('due failed'));
    await expect(invokeHandler(IPC_CHANNELS.REMINDERS_PROCESS_DUE)).rejects.toThrow('due failed');
  });
});
