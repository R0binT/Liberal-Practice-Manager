/**
 * IPC handlers for shell operations
 */

import path from 'node:path';

import { app, shell } from 'electron';

import { INVOICE_FOLDER_META_KEY } from '../../adapters/import/invoice-folder-import';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

import { focusMainWindow } from './pdf';

const isPathInsideAllowedRoot = (resolvedPath: string, root: string): boolean => {
  const normalizedRoot = path.resolve(root);
  const relative = path.relative(normalizedRoot, resolvedPath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

const assertAllowedShowItemPath = (filePath: string): string => {
  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    throw new Error('INVALID_SHELL_PATH');
  }
  const resolved = path.resolve(filePath);
  const allowedRoots: string[] = [
    app.getPath('userData'),
    app.getPath('documents'),
    app.getPath('downloads'),
    app.getPath('temp'),
  ];
  try {
    const invoiceFolder = persistence.getMetaValue(INVOICE_FOLDER_META_KEY);
    if (invoiceFolder && invoiceFolder.trim().length > 0) {
      allowedRoots.push(invoiceFolder.trim());
    }
  } catch {
    // Persistence may be locked; stick to OS path roots.
  }
  const isAllowed = allowedRoots.some(root => isPathInsideAllowedRoot(resolved, root));
  if (!isAllowed) {
    throw new Error('SHELL_PATH_NOT_ALLOWED');
  }
  return resolved;
};

export function registerShellHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.WINDOW_FOCUS_MAIN, () => {
    focusMainWindow();
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.SHELL_SHOW_ITEM_IN_FOLDER,
    async (_event, filePath: string) => {
      try {
        const resolved = assertAllowedShowItemPath(filePath);
        logger.info('Opening folder containing file', { filePath: resolved });
        shell.showItemInFolder(resolved);
      } catch (error) {
        logger.error('Failed to open folder', error);
        rethrowIpcError(error);
      }
    }
  );
}
