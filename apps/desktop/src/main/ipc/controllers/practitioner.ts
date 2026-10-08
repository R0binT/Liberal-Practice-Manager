/**
 * IPC handlers for practitioner operations
 */

import fs from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

import type { UpdatePractitionerInput } from '../../../shared/types/practitioner';
import { auditService } from '../../adapters/audit/audit';
import { ensureUnlocked } from '../../adapters/security';
import { practitionerUseCases } from '../../composition/practitioner-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerPractitionerHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.PRACTITIONER_GET, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting practitioner');
      return practitionerUseCases.getPractitioner();
    } catch (error) {
      logger.error('Failed to get practitioner', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.PRACTITIONER_UPDATE,
    async (
      _event,
      practitioner: UpdatePractitionerInput,
      signatureData?: string,
      originalSignatureData?: string
    ) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Updating practitioner');

        // If signature data is provided (base64), save it to a file
        if (signatureData) {
          const signaturePath = path.join(app.getPath('userData'), 'signature.png');
          const signatureOriginalPath = path.join(
            app.getPath('userData'),
            'signature-original.png'
          );
          if (originalSignatureData) {
            const originalBase64Data = originalSignatureData.replace(
              /^data:image\/\w+;base64,/,
              ''
            );
            const originalBuffer = Buffer.from(originalBase64Data, 'base64');
            fs.writeFileSync(signatureOriginalPath, originalBuffer);
            logger.debug('Original signature saved', { signatureOriginalPath });
          } else if (!fs.existsSync(signatureOriginalPath) && fs.existsSync(signaturePath)) {
            fs.copyFileSync(signaturePath, signatureOriginalPath);
            logger.debug('Original signature bootstrapped', { signatureOriginalPath });
          }
          // Remove data URL prefix if present
          const base64Data = signatureData.replace(/^data:image\/\w+;base64,/, '');
          const buffer = Buffer.from(base64Data, 'base64');
          fs.writeFileSync(signaturePath, buffer);
          practitioner.signaturePath = signaturePath;
          logger.debug('Signature saved', { signaturePath });
        }

        return practitionerUseCases.updatePractitioner(practitioner);
      } catch (error) {
        logger.error('Failed to update practitioner', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting practitioner signature');
      auditService.log('read', 'practitioner', 1, 'Retrieved practitioner signature');
      const practitioner = persistence.getPractitioner();

      if (practitioner?.signaturePath && fs.existsSync(practitioner.signaturePath)) {
        const buffer = fs.readFileSync(practitioner.signaturePath);
        const base64 = buffer.toString('base64');
        return `data:image/png;base64,${base64}`;
      }

      return null;
    } catch (error) {
      auditService.log('read', 'practitioner', 1, 'Failed to retrieve practitioner signature');
      logger.error('Failed to get signature', error);
      return null;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE_ORIGINAL, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting practitioner original signature');
      auditService.log('read', 'practitioner', 1, 'Retrieved practitioner original signature');
      const signatureOriginalPath = path.join(app.getPath('userData'), 'signature-original.png');
      if (fs.existsSync(signatureOriginalPath)) {
        const buffer = fs.readFileSync(signatureOriginalPath);
        const base64 = buffer.toString('base64');
        return `data:image/png;base64,${base64}`;
      }
      return null;
    } catch (error) {
      auditService.log(
        'read',
        'practitioner',
        1,
        'Failed to retrieve practitioner original signature'
      );
      logger.error('Failed to get original signature', error);
      return null;
    }
  });
}
