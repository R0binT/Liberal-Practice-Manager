/**
 * IPC handlers for practitioner operations
 */

import fs from 'node:fs';
import path from 'node:path';

import { ipcMain, app } from 'electron';

import type { UpdatePractitionerInput } from '../../../shared/types/practitioner';
import { IPC_CHANNELS } from '../../config/constants';
import { dbManager } from '../../services/data';
import { logger } from '../../utils/logger';

export function registerPractitionerHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.PRACTITIONER_GET, async () => {
    try {
      logger.debug('Getting practitioner');
      return dbManager.getPractitioner();
    } catch (error) {
      logger.error('Failed to get practitioner', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.PRACTITIONER_UPDATE,
    async (_event, practitioner: UpdatePractitionerInput, signatureData?: string) => {
      try {
        logger.info('Updating practitioner');

        // If signature data is provided (base64), save it to a file
        if (signatureData) {
          const signaturePath = path.join(app.getPath('userData'), 'signature.png');
          // Remove data URL prefix if present
          const base64Data = signatureData.replace(/^data:image\/\w+;base64,/, '');
          const buffer = Buffer.from(base64Data, 'base64');
          fs.writeFileSync(signaturePath, buffer);
          practitioner.signaturePath = signaturePath;
          logger.debug('Signature saved', { signaturePath });
        }

        return dbManager.updatePractitioner(practitioner);
      } catch (error) {
        logger.error('Failed to update practitioner', error);
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE, async () => {
    try {
      logger.debug('Getting practitioner signature');
      const practitioner = dbManager.getPractitioner();

      if (practitioner?.signaturePath && fs.existsSync(practitioner.signaturePath)) {
        const buffer = fs.readFileSync(practitioner.signaturePath);
        const base64 = buffer.toString('base64');
        return `data:image/png;base64,${base64}`;
      }

      return null;
    } catch (error) {
      logger.error('Failed to get signature', error);
      return null;
    }
  });
}
