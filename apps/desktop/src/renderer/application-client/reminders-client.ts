import type {
  ReminderProcessingResult,
  ReminderRule,
  UpdateReminderRuleInput,
} from '@practice-manager/shared';

export const listReminderRules = async (): Promise<ReminderRule[]> =>
  window.electronAPI.reminders.listRules();

export const processDueReminders = async (): Promise<ReminderProcessingResult> =>
  window.electronAPI.reminders.processDue();

export const ensureDefaultReminderRules = async (): Promise<ReminderRule[]> =>
  window.electronAPI.reminders.ensureDefaults();

export const updateReminderRule = async (
  id: number,
  input: UpdateReminderRuleInput
): Promise<ReminderRule> => window.electronAPI.reminders.updateRule(id, input);
