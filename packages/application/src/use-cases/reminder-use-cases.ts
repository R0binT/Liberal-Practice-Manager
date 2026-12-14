import {
  ReminderChannel,
  type CreateReminderRuleInput,
  type ReminderProcessingResult,
  type ReminderRule,
  type UpdateReminderRuleInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

export interface ReminderEmailPort {
  readonly sendReminderEmail: (input: {
    readonly to: string;
    readonly patientFirstName: string;
    readonly patientLastName: string;
    readonly appointmentDate: string;
    readonly minutesBeforeAppointment: number;
  }) => Promise<{ readonly success: boolean; readonly error?: string }>;
}

export class ReminderUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort,
    private readonly emailPort: ReminderEmailPort
  ) {}

  public listReminderRules(): ReminderRule[] {
    this.audit.log('read', 'system', undefined, 'Retrieved reminder rules');
    return this.persistence.listReminderRules();
  }

  public updateReminderRule(id: number, input: UpdateReminderRuleInput): ReminderRule {
    this.audit.log('update', 'system', id, 'Updated reminder rule');
    return this.persistence.updateReminderRule(id, input);
  }

  public ensureDefaultReminderRules(): ReminderRule[] {
    const existing = this.persistence.listReminderRules();
    if (existing.length > 0) {
      return existing;
    }
    const defaults: readonly CreateReminderRuleInput[] = [
      {
        isEnabled: true,
        minutesBeforeAppointment: 24 * 60,
        channel: ReminderChannel.EMAIL,
        templateKind: 'generic',
      },
      {
        isEnabled: true,
        minutesBeforeAppointment: 2 * 60,
        channel: ReminderChannel.EMAIL,
        templateKind: 'generic',
      },
    ];
    for (const rule of defaults) {
      this.persistence.createReminderRule(rule);
    }
    this.audit.log('create', 'system', undefined, 'Ensured default reminder rules');
    return this.persistence.listReminderRules();
  }

  public processDueReminders(atIso: string): Promise<ReminderProcessingResult> {
    return this.executeReminderProcessing(atIso);
  }

  private async executeReminderProcessing(atIso: string): Promise<ReminderProcessingResult> {
    const dueTasks = this.persistence.listDueReminderTasks(atIso);
    let sentCount = 0;
    let failedCount = 0;

    for (const task of dueTasks) {
      if (
        this.persistence.hasReminderDeliveryLogEntry(
          task.appointmentId,
          task.reminderRuleId,
          task.scheduledFor
        )
      ) {
        continue;
      }
      if (task.channel !== ReminderChannel.EMAIL) {
        continue;
      }

      const rule = this.persistence
        .listReminderRules()
        .find(existingRule => existingRule.id === task.reminderRuleId);
      const minutesBeforeAppointment = rule?.minutesBeforeAppointment ?? 0;

      const result = await this.emailPort.sendReminderEmail({
        to: task.patientEmail ?? '',
        patientFirstName: task.patientFirstName,
        patientLastName: task.patientLastName,
        appointmentDate: task.appointmentDate,
        minutesBeforeAppointment,
      });

      const sentAt = new Date().toISOString();
      this.persistence.recordReminderDeliveryLogEntry({
        appointmentId: task.appointmentId,
        reminderRuleId: task.reminderRuleId,
        channel: task.channel,
        recipient: task.patientEmail ?? '',
        scheduledFor: task.scheduledFor,
        sentAt,
        status: result.success ? 'sent' : 'failed',
        errorMessage: result.success ? undefined : result.error,
      });

      if (result.success) {
        sentCount += 1;
      } else {
        failedCount += 1;
      }
    }

    const processedCount = sentCount + failedCount;
    this.audit.log(
      'update',
      'system',
      undefined,
      `Processed reminders: sent=${sentCount}, failed=${failedCount}, considered=${dueTasks.length}`
    );

    return {
      scannedTasks: dueTasks.length,
      sentCount,
      failedCount,
    };
  }
}
