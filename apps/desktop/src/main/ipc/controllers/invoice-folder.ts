/**
 * IPC handlers for the invoice folder chosen in Import / Export settings.
 */

import { BrowserWindow, dialog } from 'electron';
import type { OpenDialogOptions, OpenDialogReturnValue } from 'electron';

import type {
  InvoiceFolderChooseResult,
  InvoiceFolderGetResult,
  InvoiceFolderImportResult,
} from '../../../shared/types/invoice-folder';
import {
  getStoredInvoiceFolder,
  importMissingInvoicesFromFolder,
  storeInvoiceFolder,
} from '../../adapters/import/invoice-folder-sync';
import { ensureUnlocked } from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

const emptyImport = (error: string): InvoiceFolderImportResult => ({
  success: false,
  error,
  createdCount: 0,
  skippedExistingCount: 0,
  unreadableFileNames: [],
});

/**
 * Folder dialogs need the app window as parent. Without it, Windows often
 * cancels the picker immediately when DevTools or another window has focus.
 */
const getInvoiceDialogParent = (): BrowserWindow | undefined =>
  BrowserWindow.getAllWindows().find(candidate => {
    if (candidate.isDestroyed()) {
      return false;
    }
    return !candidate.webContents.getURL().startsWith('devtools://');
  });

const showInvoiceFolderDialog = async (): Promise<OpenDialogReturnValue> => {
  const parentWindow = getInvoiceDialogParent();
  const dialogOptions: OpenDialogOptions = {
    title: 'Select invoice folder',
    properties: ['openDirectory'],
  };
  if (!parentWindow) {
    return dialog.showOpenDialog(dialogOptions);
  }
  if (parentWindow.isMinimized()) {
    parentWindow.restore();
  }
  parentWindow.show();
  parentWindow.focus();
  return dialog.showOpenDialog(parentWindow, dialogOptions);
};

export function registerInvoiceFolderHandlers(): void {
  handleFromTrustedRenderer(
    IPC_CHANNELS.INVOICE_FOLDER_GET,
    async (): Promise<InvoiceFolderGetResult> => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        return { success: true, folderPath: getStoredInvoiceFolder() };
      } catch (error) {
        logger.error('Reading invoice folder failed', error);
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.INVOICE_FOLDER_CHOOSE,
    async (): Promise<InvoiceFolderChooseResult> => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        const result = await showInvoiceFolderDialog();
        const folderPath = result.filePaths[0];
        if (result.canceled || !folderPath) {
          return { success: false, cancelled: true };
        }
        storeInvoiceFolder(folderPath);
        return { success: true, folderPath };
      } catch (error) {
        logger.error('Invoice folder selection failed', error);
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.INVOICE_FOLDER_IMPORT,
    async (): Promise<InvoiceFolderImportResult> => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        const folderPath = getStoredInvoiceFolder();
        if (!folderPath) {
          return emptyImport('Invoice folder is not set');
        }
        return importMissingInvoicesFromFolder(folderPath);
      } catch (error) {
        logger.error('Invoice folder import failed', error);
        return createErrorResponse(error);
      }
    }
  );
}
