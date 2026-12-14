jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
}));

jest.mock('node:fs/promises', () => ({
  readFile: jest.fn(),
  writeFile: jest.fn(),
}));

jest.mock('electron', () => ({
  app: { getPath: jest.fn((name: string) => `practice-${name}`) },
  dialog: {
    showSaveDialog: jest.fn(),
    showOpenDialog: jest.fn(),
  },
}));

jest.mock('exceljs', () => ({
  Workbook: class Workbook {
    readonly xlsx = {
      writeFile: (filePath: string): Promise<void> => {
        const writer = (globalThis as { __excelWriteFile?: (filePath: string) => Promise<void> })
          .__excelWriteFile;
        return writer ? writer(filePath) : Promise.resolve();
      },
    };
    addWorksheet(): {
      columns: unknown[];
      getRow: () => { font: object; fill: object };
      addRow: () => { font: object; fill: object };
    } {
      return {
        columns: [],
        getRow: () => ({ font: {}, fill: {} }),
        addRow: () => ({ font: {}, fill: {} }),
      };
    }
  },
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
  ensureEntitled: jest.fn(),
}));

jest.mock('../../../composition/data-backup-use-cases-instance', () => ({
  dataBackupUseCases: {
    exportFullSnapshot: jest.fn(),
    logFullDataExport: jest.fn(),
    importFullSnapshot: jest.fn(),
    logFullDataImport: jest.fn(),
  },
}));

jest.mock('../../../composition/monthly-revenue-export-use-cases-instance', () => ({
  monthlyRevenueExportUseCases: {
    buildExportPlan: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { dialog } from 'electron';

import { ensureEntitled, ensureUnlocked } from '../../../adapters/security';
import { dataBackupUseCases } from '../../../composition/data-backup-use-cases-instance';
import { monthlyRevenueExportUseCases } from '../../../composition/monthly-revenue-export-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerDataHandlers } from '../data';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerDataHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureEntitledMock = mockedFn(ensureEntitled);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const exportFullSnapshot = mockedFn(dataBackupUseCases.exportFullSnapshot);
const importFullSnapshot = mockedFn(dataBackupUseCases.importFullSnapshot);
const buildExportPlan = mockedFn(monthlyRevenueExportUseCases.buildExportPlan);
const existsSync = mockedFn(fs.existsSync);
const readFile = mockedFn(fsPromises.readFile);
const writeFile = mockedFn(fsPromises.writeFile);
const showSaveDialog = mockedFn(dialog.showSaveDialog);
const showOpenDialog = mockedFn(dialog.showOpenDialog);

const signatureFile = path.resolve('practice-signature.png');
const userData = path.resolve('practice-userData');

const summaryRows = [
  { kind: 'month_header', monthLabel: 'January' },
  { kind: 'patient', patientName: 'Ada', appointments: 1, amount: 50 },
  { kind: 'subtotal', monthLabel: 'January', appointments: 1, amount: 50 },
  { kind: 'spacer' },
  { kind: 'grand_total', appointments: 1, amount: 50 },
  { kind: 'other' },
];

const detailRows = [
  {
    date: '2024-01-01',
    identifier: 'F-1',
    patient: 'Ada',
    amount: 50,
    status: 'paid',
    paymentMethod: 'cash',
  },
];

const okPlan = { ok: true as const, summaryRows, detailRows };

describe('data IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureEntitledMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    exportFullSnapshot.mockReturnValue({ patients: [] });
    existsSync.mockReturnValue(false);
    readFile.mockResolvedValue(Buffer.from('img'));
    writeFile.mockResolvedValue(undefined);
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: 'C:\\out\\export.json' });
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['C:\\in\\export.json'] });
    const { app } = jest.requireMock('electron') as {
      app: { getPath: (name: string) => string };
    };
    mockedFn(app.getPath).mockImplementation((name: unknown) =>
      name === 'userData' ? userData : path.resolve(`practice-${String(name)}`)
    );
    (globalThis as { __excelWriteFile?: (filePath: string) => Promise<void> }).__excelWriteFile =
      () => Promise.resolve();
  });

  it('exports a snapshot without a signature', async () => {
    await expect(invokeHandler(IPC_CHANNELS.DATA_EXPORT)).resolves.toEqual({
      success: true,
      path: 'C:\\out\\export.json',
    });
  });

  it('embeds a readable signature and clears it when the read fails', async () => {
    exportFullSnapshot.mockReturnValue({
      practitioner: { name: 'Ada', signaturePath: signatureFile },
    });
    existsSync.mockReturnValue(true);
    await invokeHandler(IPC_CHANNELS.DATA_EXPORT);
    const written = String(writeFile.mock.calls[0]?.[1]);
    expect(written).toContain('data:image/png;base64,');
    readFile.mockRejectedValueOnce(new Error('unreadable'));
    await invokeHandler(IPC_CHANNELS.DATA_EXPORT);
  });

  it('skips a signature path that is missing on disk', async () => {
    exportFullSnapshot.mockReturnValue({
      practitioner: { name: 'Ada', signaturePath: '' },
    });
    await invokeHandler(IPC_CHANNELS.DATA_EXPORT);
    exportFullSnapshot.mockReturnValue({
      practitioner: { name: 'Ada', signaturePath: signatureFile },
    });
    existsSync.mockReturnValue(false);
    await invokeHandler(IPC_CHANNELS.DATA_EXPORT);
  });

  it('reports a cancelled export and a missing save path', async () => {
    showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: 'C:\\out\\export.json' });
    await expect(invokeHandler(IPC_CHANNELS.DATA_EXPORT)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: '' });
    await expect(invokeHandler(IPC_CHANNELS.DATA_EXPORT)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
  });

  it('returns an error response when export throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.DATA_EXPORT)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });

  it('imports a snapshot and rewrites a data-url signature', async () => {
    const { app } = jest.requireMock('electron') as {
      app: { getPath: (name: string) => string };
    };
    mockedFn(app.getPath).mockImplementation((name: unknown) =>
      name === 'userData' ? userData : path.resolve(`practice-${String(name)}`)
    );
    readFile.mockResolvedValue(
      JSON.stringify({
        practitioner: { signaturePath: 'data:image/png;base64,QQ==' },
      })
    );
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({ success: true });
    expect(importFullSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        practitioner: expect.objectContaining({
          signaturePath: path.join(userData, 'signature.png'),
        }),
      })
    );
  });

  it('imports a snapshot whose signature is not a data url', async () => {
    readFile.mockResolvedValue(JSON.stringify({ practitioner: { signaturePath: 'C:\\sig.png' } }));
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({ success: true });
    readFile.mockResolvedValue(JSON.stringify({ patients: [] }));
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({ success: true });
    readFile.mockResolvedValue(JSON.stringify({ practitioner: { name: 'Ada' } }));
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({ success: true });
  });

  it('reports a cancelled import and an empty file selection', async () => {
    showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: ['C:\\in\\export.json'] });
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: undefined });
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [] });
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
  });

  it('returns an error response when import throws', async () => {
    readFile.mockResolvedValue('not-json');
    await expect(invokeHandler(IPC_CHANNELS.DATA_IMPORT)).resolves.toMatchObject({
      success: false,
    });
  });

  it('exports monthly revenue for an array request and a filtered object request', async () => {
    buildExportPlan.mockReturnValue(okPlan);
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: true, path: 'C:\\out\\export.json' });
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: 'C:\\out\\revenue.xlsx' });
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, {
        monthKeys: ['2024-02'],
        patientQuery: ' Ada ',
      })
    ).resolves.toEqual({ success: true, path: 'C:\\out\\revenue.xlsx' });
    expect(buildExportPlan).toHaveBeenLastCalledWith(['2024-02'], 'ada');
  });

  it('treats a missing patient query as empty and reports a rejected plan', async () => {
    buildExportPlan.mockReturnValue({ ok: false, error: 'No months' });
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, {
        monthKeys: ['2024-03'],
        patientQuery: null,
      })
    ).resolves.toEqual({ success: false, error: 'No months' });
    await invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, {
      monthKeys: [],
    });
  });

  it('reports a cancelled monthly export and a write failure', async () => {
    buildExportPlan.mockReturnValue(okPlan);
    showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: 'C:\\out\\revenue.xlsx' });
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: false, cancelled: true });
    showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: '' });
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: false, cancelled: true });
    showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: 'C:\\out\\revenue.xlsx' });
    (globalThis as { __excelWriteFile?: (filePath: string) => Promise<void> }).__excelWriteFile =
      () => Promise.reject(new Error('disk'));
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: false, error: 'disk' });
  });

  it('returns an error response when the monthly export throws before planning', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: false, error: 'locked' });
  });
});
