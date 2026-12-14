jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({ existsSync: jest.fn() }));
jest.mock('node:fs/promises', () => ({ readFile: jest.fn(), writeFile: jest.fn() }));
jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => 'practice-documents') },
  dialog: { showSaveDialog: jest.fn(), showOpenDialog: jest.fn() },
}));

jest.mock('exceljs', () => ({
  then: (resolve: (value: null) => void): void => {
    resolve(null);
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

import { ensureUnlocked } from '../../../adapters/security';
import { monthlyRevenueExportUseCases } from '../../../composition/monthly-revenue-export-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerDataHandlers } from '../data';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerDataHandlers();

describe('monthly revenue export without ExcelJS', () => {
  beforeEach(() => {
    mockedFn(ensureUnlocked).mockImplementation(() => undefined);
    mockedFn(persistence.ensureInitialized).mockResolvedValue(undefined);
    mockedFn(monthlyRevenueExportUseCases.buildExportPlan).mockReturnValue({
      ok: true,
      summaryRows: [],
      detailRows: [],
    });
  });

  it('fails when the ExcelJS module does not load', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS, ['2024-01'])
    ).resolves.toEqual({ success: false, error: 'ExcelJS not loaded' });
  });
});
