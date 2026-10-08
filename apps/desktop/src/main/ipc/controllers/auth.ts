import { type WebContents } from 'electron';

import {
  changeAppPassword,
  getAuthStatus,
  getUnlockKeyFormat,
  isSessionLockDisabled,
  lockSecurity,
  migrateLegacyToAppPassword,
  setupSecurity,
  setupSecurityWithoutSessionLock,
  unlockSecurity,
} from '../../adapters/security/auth';
import { markUserInitiatedUnlockGraceWindow } from '../../adapters/security/os-session-lock';
import {
  disableOsUnlock,
  enableOsUnlock,
  getOsUnlockUiState,
  unlockWithOsVerification,
} from '../../adapters/security/os-unlock';
import { setupWithOsUnlockAndUnlock } from '../../adapters/security/setup-with-os-unlock';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

import { focusMainWindow, focusMainWindowAfterSystemCredential } from './pdf';

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

const notifyRendererAuthStatus = (sender: WebContents): void => {
  if (sender.isDestroyed()) {
    return;
  }
  try {
    sender.send(IPC_CHANNELS.AUTH_STATUS_CHANGED, getAuthStatus());
  } catch (error) {
    logger.warn('Failed to push auth status to renderer', {
      detail: error instanceof Error ? error.message : String(error),
    });
  }
};

export function registerAuthHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_GET_STATUS, async () => {
    await persistence.ensureInitialized();
    return getAuthStatus();
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_GET_UNLOCK_KEY_FORMAT, async () => {
    await persistence.ensureInitialized();
    return getUnlockKeyFormat();
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_SETUP, async (event, appPassword: unknown) => {
    await persistence.ensureInitialized();
    if (!isNonEmptyString(appPassword)) {
      throw new Error('Invalid app password.');
    }
    try {
      await setupSecurity(appPassword);
    } catch (error) {
      logger.error('Failed to setup app security', error);
      rethrowIpcError(error);
    }
    markUserInitiatedUnlockGraceWindow();
    notifyRendererAuthStatus(event.sender);
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_IS_SESSION_LOCK_DISABLED, async () => {
    await persistence.ensureInitialized();
    return isSessionLockDisabled();
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_SETUP_WITHOUT_SESSION_LOCK, async event => {
    await persistence.ensureInitialized();
    try {
      await setupSecurityWithoutSessionLock();
    } catch (error) {
      logger.error('Failed setup without session lock', error);
      rethrowIpcError(error);
    }
    markUserInitiatedUnlockGraceWindow();
    notifyRendererAuthStatus(event.sender);
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.AUTH_SETUP_WITH_OS_UNLOCK,
    async (event, reason: unknown) => {
      await persistence.ensureInitialized();
      const message = isNonEmptyString(reason) ? reason : 'Unlock Liberal Practice Manager';
      try {
        await setupWithOsUnlockAndUnlock(message);
      } catch (error) {
        logger.error('Failed OS setup+unlock', error);
        rethrowIpcError(error);
      }
      markUserInitiatedUnlockGraceWindow();
      notifyRendererAuthStatus(event.sender);
      focusMainWindowAfterSystemCredential();
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_UNLOCK, async (event, appPassword: unknown) => {
    await persistence.ensureInitialized();
    try {
      unlockSecurity(isNonEmptyString(appPassword) ? appPassword : undefined);
    } catch (error) {
      logger.error('Failed to unlock app security', error);
      rethrowIpcError(error);
    }
    markUserInitiatedUnlockGraceWindow();
    notifyRendererAuthStatus(event.sender);
    focusMainWindow();
  });

  /** Clears in-memory keys; renderer already called lock or idle timer — no push event (unlike OS sleep path). */
  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_LOCK, async event => {
    await persistence.ensureInitialized();
    lockSecurity();
    notifyRendererAuthStatus(event.sender);
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.AUTH_MIGRATE_APP_PASSWORD,
    async (_event, appPassword: unknown) => {
      await persistence.ensureInitialized();
      if (!isNonEmptyString(appPassword)) {
        throw new Error('Invalid app password.');
      }
      try {
        migrateLegacyToAppPassword(appPassword);
      } catch (error) {
        logger.error('Failed to migrate to app password', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.AUTH_CHANGE_APP_PASSWORD,
    async (_event, newPassword: unknown) => {
      await persistence.ensureInitialized();
      if (!isNonEmptyString(newPassword)) {
        throw new Error('Invalid new password.');
      }
      try {
        changeAppPassword(newPassword);
      } catch (error) {
        logger.error('Failed to change app password', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_GET_OS_UNLOCK_STATE, async () => {
    await persistence.ensureInitialized();
    return getOsUnlockUiState();
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_ENABLE_OS_UNLOCK, async () => {
    await persistence.ensureInitialized();
    try {
      await enableOsUnlock();
    } catch (error) {
      logger.error('Failed to enable OS unlock', error);
      rethrowIpcError(error);
    }
    focusMainWindowAfterSystemCredential();
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_DISABLE_OS_UNLOCK, async () => {
    await persistence.ensureInitialized();
    try {
      await disableOsUnlock();
    } catch (error) {
      logger.error('Failed to disable OS unlock', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.AUTH_UNLOCK_WITH_OS, async (event, reason: unknown) => {
    await persistence.ensureInitialized();
    const message = isNonEmptyString(reason) ? reason : 'Unlock Liberal Practice Manager';
    try {
      await unlockWithOsVerification(message);
    } catch (error) {
      logger.error('Failed OS unlock', error);
      rethrowIpcError(error);
    }
    markUserInitiatedUnlockGraceWindow();
    notifyRendererAuthStatus(event.sender);
    focusMainWindowAfterSystemCredential();
  });
}
