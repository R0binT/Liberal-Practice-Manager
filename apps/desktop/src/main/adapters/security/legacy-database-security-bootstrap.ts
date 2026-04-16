/**
 * Upgrades pre-lock-feature databases: if encryption was never initialized but the DB
 * already contains user data, bootstrap with optional session lock (no forced setup UI).
 */

import { safeStorage } from 'electron';

import { persistence } from '../../persistence';
import { logger } from '../../utils/logger';

import { getAuthStatus, setupSecurityWithoutSessionLock } from './auth';
import { markUserInitiatedUnlockGraceWindow } from './os-session-lock';

export async function bootstrapLegacyDatabaseSecurityIfNeeded(): Promise<void> {
  if (getAuthStatus() !== 'uninitialized') {
    return;
  }
  if (!persistence.hasMeaningfulUserDataBeforeSecurityInit()) {
    return;
  }
  if (!safeStorage.isEncryptionAvailable()) {
    logger.warn(
      'Legacy database has data but OS secure storage is unavailable; user must complete security setup in the app.'
    );
    return;
  }
  try {
    logger.info(
      'Existing data detected with no security init; applying encryption with session lock disabled (legacy upgrade).'
    );
    await setupSecurityWithoutSessionLock();
    markUserInitiatedUnlockGraceWindow();
  } catch (error) {
    logger.error('Failed legacy security bootstrap', error);
    throw error;
  }
}
