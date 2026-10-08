jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('electron', () => ({
  BrowserWindow: { getAllWindows: jest.fn(() => []) },
  dialog: { showOpenDialog: jest.fn() },
}));

jest.mock('../../../adapters/import/invoice-folder-sync', () => ({
  getStoredInvoiceFolder: jest.fn(),
  importMissingInvoicesFromFolder: jest.fn(),
  storeInvoiceFolder: jest.fn(),
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { BrowserWindow, dialog } from 'electron';

import {
  getStoredInvoiceFolder,
  importMissingInvoicesFromFolder,
  storeInvoiceFolder,
} from '../../../adapters/import/invoice-folder-sync';
import { ensureUnlocked } from '../../../adapters/security';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerInvoiceFolderHandlers } from '../invoice-folder';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerInvoiceFolderHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const getFolder = mockedFn(getStoredInvoiceFolder);
const storeFolder = mockedFn(storeInvoiceFolder);
const importFolder = mockedFn(importMissingInvoicesFromFolder);
const getAllWindows = mockedFn(BrowserWindow.getAllWindows);
const showOpenDialog = mockedFn(dialog.showOpenDialog);

type FakeWindow = {
  isDestroyed: () => boolean;
  webContents: { getURL: () => string };
  isMinimized: () => boolean;
  restore: jest.Mock;
  show: jest.Mock;
  focus: jest.Mock;
};

const windowFor = (options: {
  readonly destroyed: boolean;
  readonly url: string;
  readonly minimized: boolean;
}): FakeWindow => ({
  isDestroyed: () => options.destroyed,
  webContents: { getURL: () => options.url },
  isMinimized: () => options.minimized,
  restore: jest.fn(),
  show: jest.fn(),
  focus: jest.fn(),
});

describe('invoice folder IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    getFolder.mockReturnValue('C:\\invoices');
    importFolder.mockReturnValue({
      success: true,
      createdCount: 1,
      skippedExistingCount: 0,
      unreadableFileNames: [],
    });
    getAllWindows.mockReturnValue([]);
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['C:\\invoices'] });
  });

  it('returns the stored folder', async () => {
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_GET)).resolves.toEqual({
      success: true,
      folderPath: 'C:\\invoices',
    });
  });

  it('returns an error response when reading the folder fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_GET)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });

  it('opens the folder dialog without a parent window', async () => {
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE)).resolves.toEqual({
      success: true,
      folderPath: 'C:\\invoices',
    });
    expect(showOpenDialog).toHaveBeenCalledTimes(1);
    expect(storeFolder).toHaveBeenCalledWith('C:\\invoices');
  });

  it('restores a minimized parent and skips destroyed or devtools windows', async () => {
    const minimized = windowFor({
      destroyed: false,
      url: 'app://main',
      minimized: true,
    });
    getAllWindows.mockReturnValue([
      windowFor({ destroyed: true, url: 'app://dead', minimized: false }),
      windowFor({ destroyed: false, url: 'devtools://devtools', minimized: false }),
      minimized,
    ] as unknown as ReturnType<typeof BrowserWindow.getAllWindows>);
    await invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE);
    expect(minimized.restore).toHaveBeenCalled();
    expect(minimized.show).toHaveBeenCalled();
    expect(minimized.focus).toHaveBeenCalled();
  });

  it('focuses a visible parent without restoring it', async () => {
    const visible = windowFor({ destroyed: false, url: 'app://main', minimized: false });
    getAllWindows.mockReturnValue([visible] as unknown as ReturnType<
      typeof BrowserWindow.getAllWindows
    >);
    await invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE);
    expect(visible.restore).not.toHaveBeenCalled();
    expect(visible.focus).toHaveBeenCalled();
  });

  it('reports a cancelled folder dialog', async () => {
    showOpenDialog.mockResolvedValue({ canceled: true, filePaths: ['C:\\invoices'] });
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [] });
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
  });

  it('returns an error response when choosing a folder fails', async () => {
    showOpenDialog.mockRejectedValue(new Error('dialog failed'));
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE)).resolves.toEqual({
      success: false,
      error: 'dialog failed',
    });
  });

  it('imports from the stored folder', async () => {
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_IMPORT)).resolves.toEqual({
      success: true,
      createdCount: 1,
      skippedExistingCount: 0,
      unreadableFileNames: [],
    });
  });

  it('reports a missing invoice folder', async () => {
    getFolder.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_IMPORT)).resolves.toEqual({
      success: false,
      error: 'Invoice folder is not set',
      createdCount: 0,
      skippedExistingCount: 0,
      unreadableFileNames: [],
    });
  });

  it('returns an error response when import fails', async () => {
    importFolder.mockImplementation(() => {
      throw new Error('import failed');
    });
    await expect(invokeHandler(IPC_CHANNELS.INVOICE_FOLDER_IMPORT)).resolves.toEqual({
      success: false,
      error: 'import failed',
    });
  });
});
