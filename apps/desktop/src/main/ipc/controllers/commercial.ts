import type { CommercialAccessSnapshot } from '../../../shared/types';
import {
  ensureUnlocked,
  persistMainCommercialAccessSnapshot,
  readMainCommercialAccessSnapshot,
} from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerCommercialHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.COMMERCIAL_GET_SNAPSHOT, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return readMainCommercialAccessSnapshot();
    } catch (error) {
      logger.error('Failed to read commercial snapshot', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.COMMERCIAL_SET_SNAPSHOT,
    async (_event, snapshot: CommercialAccessSnapshot) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        return persistMainCommercialAccessSnapshot(snapshot);
      } catch (error) {
        logger.error('Failed to persist commercial snapshot', error);
        rethrowIpcError(error);
      }
    }
  );
}
