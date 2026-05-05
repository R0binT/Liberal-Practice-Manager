import { ipcMain } from 'electron';

import { ensureUnlocked } from '../../adapters/security';
import { reminderUseCases } from '../../composition/reminder-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { logger } from '../../utils/logger';

export function registerReminderHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.REMINDERS_LIST_RULES, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return reminderUseCases.listReminderRules();
    } catch (error) {
      logger.error('Failed to list reminder rules', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.REMINDERS_PROCESS_DUE, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return await reminderUseCases.processDueReminders(new Date().toISOString());
    } catch (error) {
      logger.error('Failed to process due reminders', error);
      throw error;
    }
  });
}
