/**
 * applyRemoteSyncChanges is exercised without calling initialize(): Jest uses the system Node
 * runtime while better-sqlite3 is built for Electron, so opening a real DB often fails locally/CI.
 * Private helpers that query SQLite (e.g. sync metadata) are stubbed; upserts are spied.
 */
jest.mock('electron', () => {
  // Jest hoists this factory above ESM imports; use require here.
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock hoisting
  const nodePath = require('node:path') as typeof import('node:path');
  // eslint-disable-next-line @typescript-eslint/no-var-requires -- jest.mock hoisting
  const nodeOs = require('node:os') as typeof import('node:os');
  return {
    app: {
      getPath: () => nodePath.join(nodeOs.tmpdir(), 'lpm-remote-sync-test-userdata'),
    },
  };
});

import { dbManager } from '../database';

type PrivateManagerMethods = {
  upsertPatientById: (patient: unknown) => unknown;
  getLatestLocalSyncUpdatedAt: (entityType: string, entityId: string) => string | undefined;
  getBillingSessionByIdRaw: (id: number) => unknown;
  upsertBillingSessionById: (session: unknown) => unknown;
  upsertInvoiceById: (invoice: unknown) => unknown;
  upsertQuoteById: (quote: unknown) => unknown;
  upsertPractitionerById: (practitioner: unknown) => unknown;
};

describe('DatabaseManager applyRemoteSyncChanges', () => {
  const manager = dbManager as unknown as PrivateManagerMethods;

  beforeEach(() => {
    const proto = Object.getPrototypeOf(dbManager) as unknown as PrivateManagerMethods;
    jest.spyOn(proto, 'getLatestLocalSyncUpdatedAt').mockReturnValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('preserves incoming id for remote patient create', () => {
    const upsertSpy = jest.spyOn(manager, 'upsertPatientById').mockImplementation(() => ({}));
    jest.spyOn(dbManager, 'getPatientById').mockReturnValue(undefined);
    const applied = dbManager.applyRemoteSyncChanges([
      {
        changeId: 'c-1',
        entityType: 'patient',
        entityId: '42',
        operation: 'create',
        payload: { firstName: 'Alice', lastName: 'Doe' },
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
    ]);
    expect(applied).toBe(1);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 42,
        firstName: 'Alice',
        lastName: 'Doe',
      })
    );
  });

  it('preserves incoming id for remote billing_session create', () => {
    const upsertSpy = jest
      .spyOn(manager, 'upsertBillingSessionById')
      .mockImplementation(() => ({}));
    jest.spyOn(manager, 'getBillingSessionByIdRaw').mockImplementation(() => undefined);
    const applied = dbManager.applyRemoteSyncChanges([
      {
        changeId: 'c-2',
        entityType: 'billing_session',
        entityId: '91',
        operation: 'create',
        payload: { patientId: 3, date: '2026-03-19', duration: 45, price: 80 },
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
    ]);
    expect(applied).toBe(1);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 91,
        patientId: 3,
      })
    );
  });

  it('preserves incoming id for remote invoice and quote create', () => {
    const invoiceUpsertSpy = jest
      .spyOn(manager, 'upsertInvoiceById')
      .mockImplementation(() => ({}));
    const quoteUpsertSpy = jest.spyOn(manager, 'upsertQuoteById').mockImplementation(() => ({}));
    jest.spyOn(dbManager, 'getInvoiceById').mockReturnValue(undefined);
    jest.spyOn(dbManager, 'getQuoteById').mockReturnValue(undefined);
    const sharedPayload = {
      patientId: 3,
      patientName: 'Alice Doe',
      sessions: [{ patientId: 3, date: '2026-03-19', duration: 45, price: 80 }],
      totalAmount: 80,
      totalDuration: 45,
    };
    const applied = dbManager.applyRemoteSyncChanges([
      {
        changeId: 'c-3',
        entityType: 'invoice',
        entityId: '150',
        operation: 'create',
        payload: sharedPayload,
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
      {
        changeId: 'c-4',
        entityType: 'quote',
        entityId: '151',
        operation: 'create',
        payload: sharedPayload,
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
    ]);
    expect(applied).toBe(2);
    expect(invoiceUpsertSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 150 }));
    expect(quoteUpsertSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 151 }));
  });

  it('preserves incoming id for remote practitioner create', () => {
    const upsertSpy = jest.spyOn(manager, 'upsertPractitionerById').mockImplementation(() => ({}));
    jest.spyOn(dbManager, 'getPractitionerById').mockReturnValue(undefined);
    const applied = dbManager.applyRemoteSyncChanges([
      {
        changeId: 'c-5',
        entityType: 'practitioner',
        entityId: '7',
        operation: 'create',
        payload: { name: 'Dr. Jane' },
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
    ]);
    expect(applied).toBe(1);
    expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 7, name: 'Dr. Jane' }));
  });

  it('does not apply stale remote patient create when local is newer', () => {
    const upsertSpy = jest.spyOn(manager, 'upsertPatientById').mockImplementation(() => ({}));
    jest.spyOn(dbManager, 'getPatientById').mockReturnValue({
      id: 42,
      firstName: 'Local',
      lastName: 'Patient',
      updatedAt: '2026-03-20T10:00:00.000Z',
    } as never);
    const applied = dbManager.applyRemoteSyncChanges([
      {
        changeId: 'c-6',
        entityType: 'patient',
        entityId: '42',
        operation: 'create',
        payload: { firstName: 'Remote', lastName: 'Older' },
        updatedAt: '2026-03-19T10:00:00.000Z',
      },
    ]);
    expect(applied).toBe(0);
    expect(upsertSpy).not.toHaveBeenCalled();
  });
});
