import type { UpdateReminderRuleInput } from '@practice-manager/shared';

import { ensureUnlocked } from '../../adapters/security';
import { reminderUseCases } from '../../composition/reminder-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerReminderHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.REMINDERS_LIST_RULES, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return reminderUseCases.listReminderRules();
    } catch (error) {
      logger.error('Failed to list reminder rules', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.REMINDERS_PROCESS_DUE, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return await reminderUseCases.processDueReminders(new Date().toISOString());
    } catch (error) {
      logger.error('Failed to process due reminders', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.REMINDERS_ENSURE_DEFAULTS, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return reminderUseCases.ensureDefaultReminderRules();
    } catch (error) {
      logger.error('Failed to ensure default reminder rules', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.REMINDERS_UPDATE_RULE,
    async (_event, id: number, input: UpdateReminderRuleInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        return reminderUseCases.updateReminderRule(id, input);
      } catch (error) {
        logger.error('Failed to update reminder rule', error);
        rethrowIpcError(error);
      }
    }
  );
}
