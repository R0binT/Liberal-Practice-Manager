import { tryAutoUnlockIfSessionLockDisabled } from './auth';
import { assertUnlockedMasterKey } from './context';

export {
  APPLICATION_LOCKED_USER_MESSAGE,
  assertUnlockedMasterKey,
  isApplicationLockedError,
  isUnlocked,
} from './context';

export function ensureUnlocked(): void {
  tryAutoUnlockIfSessionLockDisabled();
  assertUnlockedMasterKey();
}

export {
  decryptOptionalText,
  decryptText,
  encryptDeterministicText,
  encryptOptionalDeterministicText,
  encryptOptionalText,
  encryptText,
} from './crypto';
export {
  changeAppPassword,
  getAuthStatus,
  getUnlockKeyFormat,
  isSessionLockDisabled,
  lockSecurity,
  migrateLegacyToAppPassword,
  MIN_APP_PASSWORD_LENGTH,
  setupSecurity,
  setupSecurityWithoutSessionLock,
  tryAutoUnlockIfSessionLockDisabled,
  unlockSecurity,
  validateAppPasswordOrThrow,
  type AuthStatus,
  type UnlockKeyFormat,
} from './auth';
