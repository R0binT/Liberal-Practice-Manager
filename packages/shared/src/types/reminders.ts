/**
 * Reminder domain types
 */

export const ReminderChannel = {
  EMAIL: 'email',
} as const;

export type ReminderChannel = (typeof ReminderChannel)[keyof typeof ReminderChannel];

export type ReminderTemplateKind = 'generic';

export interface ReminderRule {
  readonly id?: number;
  readonly isEnabled: boolean;
  readonly minutesBeforeAppointment: number;
  readonly channel: ReminderChannel;
  readonly templateKind: ReminderTemplateKind;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface CreateReminderRuleInput {
  readonly isEnabled: boolean;
  readonly minutesBeforeAppointment: number;
  readonly channel: ReminderChannel;
  readonly templateKind: ReminderTemplateKind;
}

export interface UpdateReminderRuleInput {
  readonly isEnabled?: boolean;
  readonly minutesBeforeAppointment?: number;
  readonly channel?: ReminderChannel;
  readonly templateKind?: ReminderTemplateKind;
}

export type ReminderDeliveryStatus = 'sent' | 'failed';

export interface ReminderDeliveryLogEntry {
  readonly id?: number;
  readonly appointmentId: number;
  readonly reminderRuleId: number;
  readonly channel: ReminderChannel;
  readonly recipient: string;
  readonly scheduledFor: string;
  readonly sentAt: string;
  readonly status: ReminderDeliveryStatus;
  readonly errorMessage?: string;
  readonly createdAt?: string;
}

export interface RecordReminderDeliveryInput {
  readonly appointmentId: number;
  readonly reminderRuleId: number;
  readonly channel: ReminderChannel;
  readonly recipient: string;
  readonly scheduledFor: string;
  readonly sentAt: string;
  readonly status: ReminderDeliveryStatus;
  readonly errorMessage?: string;
}

export interface DueReminderTask {
  readonly appointmentId: number;
  readonly reminderRuleId: number;
  readonly channel: ReminderChannel;
  readonly scheduledFor: string;
  readonly patientId: number;
  readonly patientEmail?: string;
  readonly patientFirstName: string;
  readonly patientLastName: string;
  readonly appointmentDate: string;
}

export interface ReminderProcessingResult {
  readonly scannedTasks: number;
  readonly sentCount: number;
  readonly failedCount: number;
}
