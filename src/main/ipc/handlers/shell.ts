/**
 * IPC handlers for shell operations
 */

import { ipcMain, shell } from 'electron';

import { IPC_CHANNELS } from '../../config/constants';
import { logger } from '../../utils/logger';

import { focusMainWindow } from './pdf';

export function registerShellHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.WINDOW_FOCUS_MAIN, () => {
    focusMainWindow();
  });

  ipcMain.handle(IPC_CHANNELS.SHELL_SHOW_ITEM_IN_FOLDER, async (_event, filePath: string) => {
    try {
      logger.info('Opening folder containing file', { filePath });
      shell.showItemInFolder(filePath);
    } catch (error) {
      logger.error('Failed to open folder', error);
      throw error;
    }
  });
}
