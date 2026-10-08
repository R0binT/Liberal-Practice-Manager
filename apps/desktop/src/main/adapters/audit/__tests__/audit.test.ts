import type { AuditLogEntry } from '../../../../shared/types/gdpr';
import { persistence } from '../../../persistence';
import { auditService } from '../audit';

jest.mock('../../../persistence', () => ({
  persistence: {
    insertAuditLog: jest.fn(),
    getAuditLog: jest.fn(),
    getAuditLogCount: jest.fn(),
    purgeExpiredAuditLogs: jest.fn(),
  },
}));

const persistenceMock = jest.mocked(persistence);

const entry = (): AuditLogEntry => ({
  id: 1,
  timestamp: '2026-04-01T00:00:00.000Z',
  action: 'read',
  entityType: 'patient',
  createdAt: '2026-04-01T00:00:00.000Z',
});

describe('auditService', () => {
  beforeEach(() => {
    persistenceMock.insertAuditLog.mockReset();
    persistenceMock.getAuditLog.mockReset();
    persistenceMock.getAuditLogCount.mockReset();
    persistenceMock.purgeExpiredAuditLogs.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('redacts emails, phone numbers, and long digit runs', () => {
    auditService.log(
      'update',
      'patient',
      4,
      'mail Ada.Lovelace+tag@Example.com phone +33 (6) 12.34.56.78 extra +12 (345) 678-9012 3456 code 1.......2'
    );
    const details = persistenceMock.insertAuditLog.mock.calls[0]?.[0].details ?? '';
    expect(details).toContain('[REDACTED_EMAIL]');
    expect(details).toContain('[REDACTED_PHONE]');
    expect(details).toContain('[REDACTED_DIGITS]');
    expect(details).not.toContain('@');
  });

  it('truncates long details and stores null when details are empty', () => {
    auditService.log('create', 'invoice', undefined, 'a'.repeat(301));
    expect(persistenceMock.insertAuditLog.mock.calls[0]?.[0].details).toBe(`${'a'.repeat(300)}...`);
    auditService.log('read', 'system', 1, 'b'.repeat(300));
    expect(persistenceMock.insertAuditLog.mock.calls[1]?.[0].details).toBe('b'.repeat(300));
    auditService.log('delete', 'quote');
    auditService.log('export', 'practitioner', 2, '');
    expect(persistenceMock.insertAuditLog.mock.calls[2]?.[0]).toMatchObject({
      entityId: null,
      details: null,
    });
    expect(persistenceMock.insertAuditLog.mock.calls[3]?.[0].details).toBeNull();
  });

  it('swallows persistence errors', () => {
    persistenceMock.insertAuditLog.mockImplementation(() => {
      throw new Error('disk');
    });
    expect(() => auditService.log('login', 'auth', 1, 'ok')).not.toThrow();
    expect(console.error).toHaveBeenCalledWith('Failed to write audit log:', expect.any(Error));
  });

  it('reads, counts, and purges log entries', () => {
    const filters = { entityType: 'patient' as const, entityId: 7 };
    const rows = [entry()];
    persistenceMock.getAuditLog.mockReturnValue(rows);
    persistenceMock.getAuditLogCount.mockReturnValue(3);
    persistenceMock.purgeExpiredAuditLogs.mockReturnValue(2);
    expect(auditService.getLog(filters)).toBe(rows);
    expect(persistenceMock.getAuditLog).toHaveBeenCalledWith(filters);
    expect(auditService.getLogForPatient(7)).toEqual(rows);
    expect(persistenceMock.getAuditLog).toHaveBeenLastCalledWith({
      entityType: 'patient',
      entityId: 7,
    });
    expect(auditService.getLogCount(filters)).toBe(3);
    expect(auditService.purgeOldEntries(12)).toBe(2);
    expect(persistenceMock.purgeExpiredAuditLogs).toHaveBeenCalledWith(12);
  });
});
