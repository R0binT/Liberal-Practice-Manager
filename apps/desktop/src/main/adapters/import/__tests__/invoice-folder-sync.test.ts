import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { logger } from '../../../utils/logger';
import { auditService } from '../../audit/audit';
import { dbManager } from '../../persistence/database';
import { buildInvoiceFolderImportPlan, type InvoiceFolderCreation } from '../invoice-folder-import';
import {
  getStoredInvoiceFolder,
  importMissingInvoicesFromFolder,
  storeInvoiceFolder,
} from '../invoice-folder-sync';

jest.mock('node:fs/promises', () => ({
  stat: jest.fn(),
  readdir: jest.fn(),
  readFile: jest.fn(),
}));

jest.mock('../../../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

jest.mock('../../persistence/database', () => ({
  dbManager: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    getAllPatients: jest.fn(),
    listInvoiceImportKeys: jest.fn(),
    createImportedInvoice: jest.fn(),
  },
}));

jest.mock('../../audit/audit', () => ({
  auditService: { log: jest.fn() },
}));

jest.mock('../invoice-folder-import', () => {
  const actual = jest.requireActual<typeof import('../invoice-folder-import')>(
    '../invoice-folder-import'
  );
  return {
    ...actual,
    buildInvoiceFolderImportPlan: jest.fn(),
  };
});

const statMock = jest.mocked(fsPromises.stat);
const readdirMock = jest.mocked(fsPromises.readdir);
const readFileMock = jest.mocked(fsPromises.readFile);
const planMock = jest.mocked(buildInvoiceFolderImportPlan);
const dbMock = jest.mocked(dbManager);
const auditMock = jest.mocked(auditService);
const loggerMock = jest.mocked(logger);

type CreatedInvoice = { readonly id?: number };

type InvoiceCreator = {
  mockReset: () => void;
  mockReturnValueOnce: (value: CreatedInvoice) => InvoiceCreator;
  mockImplementationOnce: (impl: () => CreatedInvoice) => InvoiceCreator;
};

const createImportedInvoice = dbManager.createImportedInvoice as unknown as InvoiceCreator;

const directoryEntry = (
  name: string,
  isFile: boolean
): { name: string; isFile: () => boolean } => ({
  name,
  isFile: () => isFile,
});

const creation = (overrides: Partial<InvoiceFolderCreation> = {}): InvoiceFolderCreation => ({
  absolutePath: path.join('C:/factures', 'a.pdf'),
  sessions: [],
  totalAmount: 10,
  totalDuration: 0,
  createdAt: '2026-03-04T12:00:00.000Z',
  ...overrides,
});

describe('invoice folder sync', () => {
  beforeEach(() => {
    statMock.mockReset();
    readdirMock.mockReset();
    readFileMock.mockReset();
    planMock.mockReset();
    dbMock.getMetaValue.mockReset();
    dbMock.setMetaValue.mockReset();
    dbMock.getAllPatients.mockReset();
    dbMock.listInvoiceImportKeys.mockReset();
    createImportedInvoice.mockReset();
    auditMock.log.mockReset();
    loggerMock.error.mockReset();
  });

  it('stores and reads the selected folder', () => {
    storeInvoiceFolder('relative/invoices');
    expect(dbMock.setMetaValue).toHaveBeenCalledWith(
      'invoiceImportFolder',
      path.resolve('relative/invoices')
    );
    dbMock.getMetaValue.mockReturnValueOnce(undefined);
    dbMock.getMetaValue.mockReturnValueOnce('');
    dbMock.getMetaValue.mockReturnValueOnce('   ');
    dbMock.getMetaValue.mockReturnValueOnce('  C:/factures  ');
    expect(getStoredInvoiceFolder()).toBeNull();
    expect(getStoredInvoiceFolder()).toBeNull();
    expect(getStoredInvoiceFolder()).toBeNull();
    expect(getStoredInvoiceFolder()).toBe('C:/factures');
  });

  it('fails when the folder is missing or is not a directory', async () => {
    statMock.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(importMissingInvoicesFromFolder('C:/missing')).resolves.toEqual({
      success: false,
      error: 'Invoice folder was not found',
      createdCount: 0,
      skippedExistingCount: 0,
      unreadableFileNames: [],
    });
    statMock.mockResolvedValueOnce({ isDirectory: () => false, size: 1 } as Awaited<
      ReturnType<typeof fsPromises.stat>
    >);
    await expect(importMissingInvoicesFromFolder('C:/file.pdf')).resolves.toMatchObject({
      success: false,
      error: 'Invoice folder is not a directory',
    });
  });

  it('imports readable PDFs and records files that cannot be saved', async () => {
    const folder = 'C:/factures';
    statMock.mockImplementation(async target => {
      const value = String(target);
      if (value === path.resolve(folder)) {
        return { isDirectory: () => true, size: 0 } as Awaited<ReturnType<typeof fsPromises.stat>>;
      }
      if (value.endsWith('huge.pdf')) {
        return { isDirectory: () => false, size: 20_000_001 } as Awaited<
          ReturnType<typeof fsPromises.stat>
        >;
      }
      if (value.endsWith('exact.pdf')) {
        return { isDirectory: () => false, size: 20_000_000 } as Awaited<
          ReturnType<typeof fsPromises.stat>
        >;
      }
      return { isDirectory: () => false, size: 12 } as Awaited<ReturnType<typeof fsPromises.stat>>;
    });
    readdirMock.mockResolvedValue([
      directoryEntry('subdir', false),
      directoryEntry('devis_2026.pdf', true),
      directoryEntry('notes.txt', true),
      directoryEntry('huge.pdf', true),
      directoryEntry('exact.pdf', true),
      directoryEntry('Facture.PDF', true),
    ] as unknown as Awaited<ReturnType<typeof fsPromises.readdir>>);
    readFileMock.mockResolvedValue(Buffer.from('stream\nBT (X) Tj ET\nendstream\n', 'latin1'));
    dbMock.getAllPatients.mockReturnValue([
      { firstName: 'No', lastName: 'Id' },
      { id: 3, firstName: 'Ada', lastName: 'Lovelace' },
    ]);
    dbMock.listInvoiceImportKeys.mockReturnValue([]);
    const bare = creation({ absolutePath: path.join(folder, 'bare.pdf'), patientName: '' });
    const full = creation({
      absolutePath: path.join(folder, 'full.pdf'),
      patientId: 3,
      patientName: 'Ada Lovelace',
      invoiceIdentifier: 'facture-2026-001',
      periodStart: '2026-03-01',
      periodEnd: '2026-03-04',
    });
    const unnamed = creation({ absolutePath: path.join(folder, 'unnamed.pdf') });
    const broken = creation({ absolutePath: path.join(folder, 'broken.pdf') });
    planMock.mockReturnValue({
      creations: [bare, full, unnamed, broken],
      skippedExistingCount: 2,
      unreadableFileNames: ['already-bad.pdf'],
    });
    createImportedInvoice
      .mockReturnValueOnce({ id: undefined })
      .mockReturnValueOnce({ id: 9 })
      .mockReturnValueOnce({})
      .mockImplementationOnce(() => {
        throw new Error('disk');
      });

    const actual = await importMissingInvoicesFromFolder(folder);

    expect(actual).toEqual({
      success: true,
      createdCount: 3,
      skippedExistingCount: 2,
      unreadableFileNames: ['already-bad.pdf', 'broken.pdf'],
    });
    expect(readFileMock).toHaveBeenCalledTimes(2);
    expect(planMock).toHaveBeenCalledWith(
      expect.objectContaining({
        patients: [{ id: 3, firstName: 'Ada', lastName: 'Lovelace' }],
      })
    );
    const plannedFiles = planMock.mock.calls[0]?.[0].files ?? [];
    expect(plannedFiles.map(file => file.fileName)).toEqual([
      'huge.pdf',
      'exact.pdf',
      'Facture.PDF',
    ]);
    expect(plannedFiles[0]?.text).toBe('');
    expect(plannedFiles[1]?.text.length).toBeGreaterThan(0);
    expect(dbMock.createImportedInvoice).toHaveBeenNthCalledWith(1, {
      sessions: [],
      totalAmount: 10,
      totalDuration: 0,
      createdAt: '2026-03-04T12:00:00.000Z',
      savedPath: bare.absolutePath,
    });
    expect(dbMock.createImportedInvoice).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        patientId: 3,
        patientName: 'Ada Lovelace',
        invoiceIdentifier: 'facture-2026-001',
        periodStart: '2026-03-01',
        periodEnd: '2026-03-04',
      })
    );
    expect(auditMock.log).toHaveBeenCalledTimes(1);
    expect(auditMock.log).toHaveBeenCalledWith('create', 'invoice', 9);
    expect(loggerMock.error).toHaveBeenCalledWith(
      'Failed to import invoice file',
      expect.any(Error)
    );
  });
});
