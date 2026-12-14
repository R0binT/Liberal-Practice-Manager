import { ReminderChannel, type DueReminderTask, type ReminderRule } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { ReminderUseCases, type ReminderEmailPort } from '../use-cases/reminder-use-cases';

describe('ReminderUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      | 'listReminderRules'
      | 'createReminderRule'
      | 'listDueReminderTasks'
      | 'hasReminderDeliveryLogEntry'
      | 'recordReminderDeliveryLogEntry'
    >
  > => ({
    listReminderRules: jest.fn(),
    createReminderRule: jest.fn(),
    listDueReminderTasks: jest.fn(),
    hasReminderDeliveryLogEntry: jest.fn(),
    recordReminderDeliveryLogEntry: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  const buildEmailStub = (): jest.Mocked<ReminderEmailPort> => ({
    sendReminderEmail: jest.fn(),
  });

  test('processDueReminders sends and records delivery logs', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const email = buildEmailStub();
    const persistence = persistenceMethods as unknown as PersistencePort;

    const task: DueReminderTask = {
      appointmentId: 5,
      reminderRuleId: 2,
      channel: ReminderChannel.EMAIL,
      scheduledFor: '2026-04-21T08:00:00.000Z',
      patientId: 11,
      patientEmail: 'alice@example.test',
      patientFirstName: 'Alice',
      patientLastName: 'Doe',
      appointmentDate: '2026-04-22T08:00:00.000Z',
    };

    const rule: ReminderRule = {
      id: 2,
      isEnabled: true,
      minutesBeforeAppointment: 1440,
      channel: ReminderChannel.EMAIL,
      templateKind: 'generic',
    };

    persistenceMethods.listDueReminderTasks.mockReturnValue([task]);
    persistenceMethods.listReminderRules.mockReturnValue([rule]);
    persistenceMethods.hasReminderDeliveryLogEntry.mockReturnValue(false);
    email.sendReminderEmail.mockResolvedValue({ success: true });

    const useCases = new ReminderUseCases(persistence, audit, email);
    const actual = await useCases.processDueReminders('2026-04-21T08:00:00.000Z');

    expect(actual).toEqual({
      scannedTasks: 1,
      sentCount: 1,
      failedCount: 0,
    });
    expect(email.sendReminderEmail).toHaveBeenCalledWith({
      to: 'alice@example.test',
      patientFirstName: 'Alice',
      patientLastName: 'Doe',
      appointmentDate: '2026-04-22T08:00:00.000Z',
      minutesBeforeAppointment: 1440,
    });
    expect(persistenceMethods.recordReminderDeliveryLogEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentId: 5,
        reminderRuleId: 2,
        status: 'sent',
      })
    );
  });

  test('processDueReminders skips already logged deliveries', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const email = buildEmailStub();
    const persistence = persistenceMethods as unknown as PersistencePort;

    const task: DueReminderTask = {
      appointmentId: 5,
      reminderRuleId: 2,
      channel: ReminderChannel.EMAIL,
      scheduledFor: '2026-04-21T08:00:00.000Z',
      patientId: 11,
      patientEmail: 'alice@example.test',
      patientFirstName: 'Alice',
      patientLastName: 'Doe',
      appointmentDate: '2026-04-22T08:00:00.000Z',
    };

    persistenceMethods.listDueReminderTasks.mockReturnValue([task]);
    persistenceMethods.listReminderRules.mockReturnValue([]);
    persistenceMethods.hasReminderDeliveryLogEntry.mockReturnValue(true);

    const useCases = new ReminderUseCases(persistence, audit, email);
    const actual = await useCases.processDueReminders('2026-04-21T08:00:00.000Z');

    expect(actual).toEqual({
      scannedTasks: 1,
      sentCount: 0,
      failedCount: 0,
    });
    expect(email.sendReminderEmail).not.toHaveBeenCalled();
    expect(persistenceMethods.recordReminderDeliveryLogEntry).not.toHaveBeenCalled();
  });

  test('listReminderRules audits the read and returns the rules', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const rules: ReminderRule[] = [
      {
        id: 1,
        isEnabled: true,
        minutesBeforeAppointment: 60,
        channel: ReminderChannel.EMAIL,
        templateKind: 'generic',
      },
    ];
    persistenceMethods.listReminderRules.mockReturnValue(rules);
    const useCases = new ReminderUseCases(persistence, audit, buildEmailStub());
    expect(useCases.listReminderRules()).toBe(rules);
    expect(audit.log).toHaveBeenCalledWith(
      'read',
      'system',
      undefined,
      'Retrieved reminder rules'
    );
  });

  test('processDueReminders skips channels other than email', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const email = buildEmailStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const task: DueReminderTask = {
      appointmentId: 6,
      reminderRuleId: 2,
      channel: 'sms' as unknown as ReminderChannel,
      scheduledFor: '2026-04-21T08:00:00.000Z',
      patientId: 11,
      patientEmail: 'alice@example.test',
      patientFirstName: 'Alice',
      patientLastName: 'Doe',
      appointmentDate: '2026-04-22T08:00:00.000Z',
    };
    persistenceMethods.listDueReminderTasks.mockReturnValue([task]);
    persistenceMethods.hasReminderDeliveryLogEntry.mockReturnValue(false);
    const useCases = new ReminderUseCases(persistence, audit, email);
    const actual = await useCases.processDueReminders('2026-04-21T08:00:00.000Z');
    expect(actual).toEqual({ scannedTasks: 1, sentCount: 0, failedCount: 0 });
    expect(email.sendReminderEmail).not.toHaveBeenCalled();
    expect(persistenceMethods.recordReminderDeliveryLogEntry).not.toHaveBeenCalled();
  });

  test('processDueReminders records a failure when the rule and email are missing', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const email = buildEmailStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const task: DueReminderTask = {
      appointmentId: 8,
      reminderRuleId: 9,
      channel: ReminderChannel.EMAIL,
      scheduledFor: '2026-04-21T08:00:00.000Z',
      patientId: 11,
      patientFirstName: 'Bob',
      patientLastName: 'Stone',
      appointmentDate: '2026-04-22T08:00:00.000Z',
    };
    persistenceMethods.listDueReminderTasks.mockReturnValue([task]);
    persistenceMethods.listReminderRules.mockReturnValue([]);
    persistenceMethods.hasReminderDeliveryLogEntry.mockReturnValue(false);
    email.sendReminderEmail.mockResolvedValue({ success: false, error: 'smtp down' });
    const useCases = new ReminderUseCases(persistence, audit, email);
    const actual = await useCases.processDueReminders('2026-04-21T08:00:00.000Z');
    expect(actual).toEqual({ scannedTasks: 1, sentCount: 0, failedCount: 1 });
    expect(email.sendReminderEmail).toHaveBeenCalledWith({
      to: '',
      patientFirstName: 'Bob',
      patientLastName: 'Stone',
      appointmentDate: '2026-04-22T08:00:00.000Z',
      minutesBeforeAppointment: 0,
    });
    expect(persistenceMethods.recordReminderDeliveryLogEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: '',
        status: 'failed',
        errorMessage: 'smtp down',
      })
    );
  });

  test('ensureDefaultReminderRules creates 24h and 2h rules when none exist', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const email = buildEmailStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
  persistenceMethods.listReminderRules
      .mockReturnValueOnce([])
      .mockReturnValueOnce([
        { id: 1, isEnabled: true, minutesBeforeAppointment: 1440, channel: ReminderChannel.EMAIL, templateKind: 'generic' },
      ]);
    persistenceMethods.createReminderRule.mockImplementation(input => ({
      id: input.minutesBeforeAppointment === 1440 ? 1 : 2,
      ...input,
    }));
    const useCases = new ReminderUseCases(persistence, audit, email);
    const rules = useCases.ensureDefaultReminderRules();
    expect(persistenceMethods.createReminderRule).toHaveBeenCalledTimes(2);
    expect(rules).toHaveLength(1);
  });
});
