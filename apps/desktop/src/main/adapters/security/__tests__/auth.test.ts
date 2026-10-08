jest.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: jest.fn(),
    encryptString: jest.fn(),
    decryptString: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    runRawUpdate: jest.fn(),
    migrateSensitiveDataToEncrypted: jest.fn(),
  },
}));

import { safeStorage } from 'electron';

import { persistence } from '../../../persistence';
import {
  changeAppPassword,
  clearSessionLockDisabledPreference,
  getAuthStatus,
  getUnlockKeyFormat,
  isSessionLockDisabled,
  lockSecurity,
  migrateLegacyToAppPassword,
  MIN_APP_PASSWORD_LENGTH,
  restoreSessionLockDisabledForLegacyKeyOnly,
  setupSecurity,
  setupSecurityWithoutSessionLock,
  tryAutoUnlockIfSessionLockDisabled,
  unlockSecurity,
  validateAppPasswordOrThrow,
} from '../auth';
import { clearMasterKey, isUnlocked } from '../context';
import * as securityContext from '../context';
import * as cryptoAdapter from '../crypto';
import { ensureUnlocked } from '../index';
import * as securityIndex from '../index';

const META_ENCRYPTED = 'security:encrypted';
const META_MASTER_KEY = 'security:masterKey';
const META_SESSION_LOCK_DISABLED = 'security:sessionLockDisabled';

const PASSWORD = 'correct-horse';
const NEXT_PASSWORD = 'next-password-value';

const isEncryptionAvailable = safeStorage.isEncryptionAvailable as jest.MockedFunction<
  () => boolean
>;
const encryptString = safeStorage.encryptString as jest.MockedFunction<
  (plainText: string) => Buffer
>;
const decryptString = safeStorage.decryptString as jest.MockedFunction<
  (encrypted: Buffer) => string
>;
const getMetaValue = persistence.getMetaValue as jest.MockedFunction<
  (key: string) => string | undefined
>;
const setMetaValue = persistence.setMetaValue as jest.MockedFunction<
  (key: string, value: string) => void
>;
const runRawUpdate = persistence.runRawUpdate as jest.MockedFunction<
  (sql: string, params: unknown[]) => number
>;
const migrateSensitiveDataToEncrypted =
  persistence.migrateSensitiveDataToEncrypted as jest.MockedFunction<() => Promise<void>>;

const meta = new Map<string, string>();

function installDoubles(): void {
  meta.clear();
  clearMasterKey();
  isEncryptionAvailable.mockReturnValue(true);
  encryptString.mockImplementation((value: string) => Buffer.from(value, 'utf8'));
  decryptString.mockImplementation((value: Buffer) => value.toString('utf8'));
  getMetaValue.mockImplementation((key: string) => meta.get(key));
  setMetaValue.mockImplementation((key: string, value: string) => {
    meta.set(key, value);
  });
  runRawUpdate.mockImplementation((_sql: string, params: unknown[]) => {
    const key = params[0];
    if (typeof key === 'string') {
      meta.delete(key);
    }
    return 1;
  });
  migrateSensitiveDataToEncrypted.mockResolvedValue(undefined);
}

function storeInnerPayload(innerBase64: string): void {
  meta.set(META_ENCRYPTED, 'true');
  meta.set(META_MASTER_KEY, Buffer.from(innerBase64, 'utf8').toString('base64'));
}

describe('auth', () => {
  beforeEach(() => {
    installDoubles();
  });

  afterEach(() => {
    clearMasterKey();
  });

  it('exports the minimum app password length', () => {
    expect(MIN_APP_PASSWORD_LENGTH).toBe(10);
  });

  it('re-exports the security surface from the barrel', () => {
    const exportedValues: readonly unknown[] = [
      securityIndex.APPLICATION_LOCKED_USER_MESSAGE,
      securityIndex.assertUnlockedMasterKey,
      securityIndex.isApplicationLockedError,
      securityIndex.isUnlocked,
      securityIndex.ensureUnlocked,
      securityIndex.decryptOptionalText,
      securityIndex.decryptText,
      securityIndex.encryptDeterministicText,
      securityIndex.encryptOptionalDeterministicText,
      securityIndex.encryptOptionalText,
      securityIndex.encryptText,
      securityIndex.changeAppPassword,
      securityIndex.getAuthStatus,
      securityIndex.getUnlockKeyFormat,
      securityIndex.isSessionLockDisabled,
      securityIndex.lockSecurity,
      securityIndex.migrateLegacyToAppPassword,
      securityIndex.MIN_APP_PASSWORD_LENGTH,
      securityIndex.setupSecurity,
      securityIndex.setupSecurityWithoutSessionLock,
      securityIndex.tryAutoUnlockIfSessionLockDisabled,
      securityIndex.unlockSecurity,
      securityIndex.validateAppPasswordOrThrow,
    ];
    expect(exportedValues.every(value => value !== undefined)).toBe(true);
  });

  describe('validateAppPasswordOrThrow', () => {
    it('rejects a short password', () => {
      expect(() => validateAppPasswordOrThrow('short')).toThrow('APP_PASSWORD_TOO_SHORT');
    });

    it('accepts a password at the minimum length', () => {
      expect(() => validateAppPasswordOrThrow('1234567890')).not.toThrow();
    });
  });

  describe('session lock preference', () => {
    it('reads and clears the disabled flag', () => {
      expect(isSessionLockDisabled()).toBe(false);
      meta.set(META_SESSION_LOCK_DISABLED, 'true');
      expect(isSessionLockDisabled()).toBe(true);
      clearSessionLockDisabledPreference();
      expect(isSessionLockDisabled()).toBe(false);
      expect(runRawUpdate).toHaveBeenCalledWith('DELETE FROM meta WHERE key = ?', [
        META_SESSION_LOCK_DISABLED,
      ]);
    });
  });

  describe('restoreSessionLockDisabledForLegacyKeyOnly', () => {
    it('does nothing when encryption is not initialized', () => {
      restoreSessionLockDisabledForLegacyKeyOnly();
      expect(meta.has(META_SESSION_LOCK_DISABLED)).toBe(false);
    });

    it('does nothing when the stored key is password-wrapped', async () => {
      await setupSecurity(PASSWORD);
      restoreSessionLockDisabledForLegacyKeyOnly();
      expect(isSessionLockDisabled()).toBe(false);
    });

    it('sets the flag for a legacy key', async () => {
      await setupSecurityWithoutSessionLock();
      clearSessionLockDisabledPreference();
      expect(isSessionLockDisabled()).toBe(false);
      restoreSessionLockDisabledForLegacyKeyOnly();
      expect(isSessionLockDisabled()).toBe(true);
    });
  });

  describe('tryAutoUnlockIfSessionLockDisabled', () => {
    it('does nothing when encryption is not initialized', () => {
      meta.set(META_SESSION_LOCK_DISABLED, 'true');
      tryAutoUnlockIfSessionLockDisabled();
      expect(isUnlocked()).toBe(false);
    });

    it('does nothing when session lock is still enabled', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      tryAutoUnlockIfSessionLockDisabled();
      expect(isUnlocked()).toBe(false);
    });

    it('does nothing when the session is already unlocked', async () => {
      await setupSecurityWithoutSessionLock();
      decryptString.mockClear();
      tryAutoUnlockIfSessionLockDisabled();
      expect(decryptString).not.toHaveBeenCalled();
      expect(isUnlocked()).toBe(true);
    });

    it('stays locked when loading the key throws', () => {
      meta.set(META_ENCRYPTED, 'true');
      meta.set(META_SESSION_LOCK_DISABLED, 'true');
      meta.set(META_MASTER_KEY, Buffer.from('cipher').toString('base64'));
      decryptString.mockImplementation(() => {
        throw new Error('corrupt');
      });
      tryAutoUnlockIfSessionLockDisabled();
      expect(isUnlocked()).toBe(false);
    });

    it('stays locked when the stored master key row is missing', () => {
      meta.set(META_ENCRYPTED, 'true');
      meta.set(META_SESSION_LOCK_DISABLED, 'true');
      tryAutoUnlockIfSessionLockDisabled();
      expect(isUnlocked()).toBe(false);
    });

    it('unlocks a legacy key when session lock is disabled', async () => {
      await setupSecurityWithoutSessionLock();
      clearMasterKey();
      tryAutoUnlockIfSessionLockDisabled();
      expect(isUnlocked()).toBe(true);
    });
  });

  describe('getAuthStatus', () => {
    it('is uninitialized without a stored key or encryption flag', () => {
      expect(getAuthStatus()).toBe('uninitialized');
      meta.set(META_MASTER_KEY, 'abc');
      expect(getAuthStatus()).toBe('uninitialized');
      meta.clear();
      meta.set(META_ENCRYPTED, 'true');
      expect(getAuthStatus()).toBe('uninitialized');
    });

    it('is locked after setup when the session is locked', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(getAuthStatus()).toBe('locked');
    });

    it('is unlocked after setup', async () => {
      await setupSecurity(PASSWORD);
      expect(getAuthStatus()).toBe('unlocked');
    });
  });

  describe('getUnlockKeyFormat', () => {
    it('returns none when security is not initialized', () => {
      expect(getUnlockKeyFormat()).toBe('none');
      meta.set(META_MASTER_KEY, 'abc');
      expect(getUnlockKeyFormat()).toBe('none');
    });

    it('returns password for a wrapped key', async () => {
      await setupSecurity(PASSWORD);
      expect(getUnlockKeyFormat()).toBe('password');
    });

    it('returns legacy for a raw 32-byte key', async () => {
      await setupSecurityWithoutSessionLock();
      expect(getUnlockKeyFormat()).toBe('legacy');
    });

    it('returns none when the inner payload length is invalid', () => {
      storeInnerPayload(Buffer.from('short').toString('base64'));
      expect(getUnlockKeyFormat()).toBe('none');
    });

    it('returns none when decrypt throws', () => {
      meta.set(META_ENCRYPTED, 'true');
      meta.set(META_MASTER_KEY, Buffer.from('cipher').toString('base64'));
      decryptString.mockImplementation(() => {
        throw new Error('decrypt failed');
      });
      expect(getUnlockKeyFormat()).toBe('none');
    });
  });

  describe('setupSecurity', () => {
    it('initializes a password-wrapped key', async () => {
      await setupSecurity(PASSWORD);
      expect(isUnlocked()).toBe(true);
      expect(meta.get(META_ENCRYPTED)).toBe('true');
      expect(isSessionLockDisabled()).toBe(false);
      expect(migrateSensitiveDataToEncrypted).toHaveBeenCalledTimes(1);
    });

    it('rejects a short password before writing meta', async () => {
      await expect(setupSecurity('short')).rejects.toThrow('APP_PASSWORD_TOO_SHORT');
      expect(meta.size).toBe(0);
    });

    it('rejects a second initialization', async () => {
      await setupSecurity(PASSWORD);
      await expect(setupSecurity(PASSWORD)).rejects.toThrow(
        'Security has already been initialized.'
      );
    });

    it('rolls back meta when migration throws', async () => {
      const failure = new Error('migrate failed');
      migrateSensitiveDataToEncrypted.mockRejectedValue(failure);
      await expect(setupSecurity(PASSWORD)).rejects.toBe(failure);
      expect(isUnlocked()).toBe(false);
      expect(meta.get(META_ENCRYPTED)).toBe('false');
      expect(meta.has(META_MASTER_KEY)).toBe(false);
    });
  });

  describe('setupSecurityWithoutSessionLock', () => {
    it('initializes a legacy key and disables session lock', async () => {
      await setupSecurityWithoutSessionLock();
      expect(isUnlocked()).toBe(true);
      expect(getUnlockKeyFormat()).toBe('legacy');
      expect(isSessionLockDisabled()).toBe(true);
      expect(meta.get(META_ENCRYPTED)).toBe('true');
    });

    it('rejects a second initialization', async () => {
      await setupSecurityWithoutSessionLock();
      await expect(setupSecurityWithoutSessionLock()).rejects.toThrow(
        'Security has already been initialized.'
      );
    });

    it('throws when OS secure storage is unavailable', async () => {
      isEncryptionAvailable.mockReturnValue(false);
      await expect(setupSecurityWithoutSessionLock()).rejects.toThrow(
        'OS secure storage is not available on this system.'
      );
      expect(meta.has(META_ENCRYPTED)).toBe(false);
    });

    it('rolls back meta when migration throws', async () => {
      const failure = new Error('migrate failed');
      migrateSensitiveDataToEncrypted.mockRejectedValue(failure);
      await expect(setupSecurityWithoutSessionLock()).rejects.toBe(failure);
      expect(isUnlocked()).toBe(false);
      expect(meta.get(META_ENCRYPTED)).toBe('false');
      expect(meta.has(META_MASTER_KEY)).toBe(false);
      expect(isSessionLockDisabled()).toBe(false);
    });

    it('rejects a master key that is not 32 bytes and rolls back', async () => {
      jest.spyOn(cryptoAdapter, 'createMasterKey').mockReturnValue(Buffer.alloc(8));
      await expect(setupSecurityWithoutSessionLock()).rejects.toThrow('Invalid master key length.');
      expect(isUnlocked()).toBe(false);
      expect(meta.get(META_ENCRYPTED)).toBe('false');
      expect(meta.has(META_MASTER_KEY)).toBe(false);
    });
  });

  describe('unlockSecurity', () => {
    it('throws when security is not initialized', () => {
      expect(() => unlockSecurity(PASSWORD)).toThrow('Security is not initialized yet.');
    });

    it('returns when the session is already unlocked', async () => {
      await setupSecurity(PASSWORD);
      decryptString.mockClear();
      unlockSecurity(PASSWORD);
      expect(decryptString).not.toHaveBeenCalled();
    });

    it('requires a password for a wrapped key', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(() => unlockSecurity()).toThrow('APP_PASSWORD_REQUIRED');
      expect(() => unlockSecurity('')).toThrow('APP_PASSWORD_REQUIRED');
      expect(isUnlocked()).toBe(false);
    });

    it('rejects a short password for a wrapped key', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(() => unlockSecurity('short')).toThrow('APP_PASSWORD_TOO_SHORT');
    });

    it('unlocks with the correct password', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      unlockSecurity(PASSWORD);
      expect(isUnlocked()).toBe(true);
    });

    it('throws when the stored key length is invalid', () => {
      storeInnerPayload(Buffer.from('short').toString('base64'));
      expect(() => unlockSecurity()).toThrow('Invalid master key storage format.');
    });
  });

  describe('lockSecurity', () => {
    it('keeps the key when session lock is disabled', async () => {
      await setupSecurityWithoutSessionLock();
      lockSecurity();
      expect(isUnlocked()).toBe(true);
    });

    it('clears the key when session lock is enabled', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(isUnlocked()).toBe(false);
    });
  });

  describe('migrateLegacyToAppPassword', () => {
    it('throws when the session is locked', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(() => migrateLegacyToAppPassword(PASSWORD)).toThrow(
        'Application must be unlocked to add an app password.'
      );
    });

    it('throws when the key is not legacy', async () => {
      await setupSecurity(PASSWORD);
      expect(() => migrateLegacyToAppPassword(NEXT_PASSWORD)).toThrow(
        'Migration only applies to legacy key storage.'
      );
    });

    it('throws when the master key is not loaded', async () => {
      await setupSecurityWithoutSessionLock();
      jest.spyOn(securityContext, 'getMasterKey').mockReturnValue(null);
      expect(() => migrateLegacyToAppPassword(PASSWORD)).toThrow('Master key is not loaded.');
    });

    it('rewraps a legacy key with an app password', async () => {
      await setupSecurityWithoutSessionLock();
      migrateLegacyToAppPassword(PASSWORD);
      expect(getUnlockKeyFormat()).toBe('password');
      expect(isSessionLockDisabled()).toBe(false);
      lockSecurity();
      unlockSecurity(PASSWORD);
      expect(isUnlocked()).toBe(true);
    });
  });

  describe('changeAppPassword', () => {
    it('throws when the session is locked', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(() => changeAppPassword(NEXT_PASSWORD)).toThrow(
        'Application must be unlocked to change the app password.'
      );
    });

    it('throws when an app password is not enabled', async () => {
      await setupSecurityWithoutSessionLock();
      expect(() => changeAppPassword(PASSWORD)).toThrow(
        'App password is not enabled for this database.'
      );
    });

    it('throws when the master key is not loaded', async () => {
      await setupSecurity(PASSWORD);
      jest.spyOn(securityContext, 'getMasterKey').mockReturnValue(null);
      expect(() => changeAppPassword(NEXT_PASSWORD)).toThrow('Master key is not loaded.');
    });

    it('rewraps the key with the new password', async () => {
      await setupSecurity(PASSWORD);
      changeAppPassword(NEXT_PASSWORD);
      lockSecurity();
      unlockSecurity(NEXT_PASSWORD);
      expect(isUnlocked()).toBe(true);
    });
  });

  describe('ensureUnlocked', () => {
    it('throws while the session is locked', async () => {
      await setupSecurity(PASSWORD);
      lockSecurity();
      expect(() => ensureUnlocked()).toThrow('Application is locked');
    });

    it('passes when the session is unlocked', async () => {
      await setupSecurity(PASSWORD);
      expect(() => ensureUnlocked()).not.toThrow();
    });

    it('auto-unlocks when session lock is disabled', async () => {
      await setupSecurityWithoutSessionLock();
      clearMasterKey();
      ensureUnlocked();
      expect(isUnlocked()).toBe(true);
    });
  });
});
