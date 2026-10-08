/**
 * IPC handlers for shell operations
 */

import { shell } from 'electron';

import { IPC_CHANNELS } from '../../config/constants';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

import { focusMainWindow } from './pdf';

export function registerShellHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.WINDOW_FOCUS_MAIN, () => {
    focusMainWindow();
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.SHELL_SHOW_ITEM_IN_FOLDER,
    async (_event, filePath: string) => {
      try {
        logger.info('Opening folder containing file', { filePath });
        shell.showItemInFolder(filePath);
      } catch (error) {
        logger.error('Failed to open folder', error);
        rethrowIpcError(error);
      }
    }
  );
}
