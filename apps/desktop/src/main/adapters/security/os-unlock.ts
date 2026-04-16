/**
 * Optional "unlock with OS" path: after user verification (Touch ID / Windows Hello / PIN),
 * load a data-encryption key from the OS credential store and decrypt a sealed copy of the master key.
 */

import crypto from 'node:crypto';

import { systemPreferences } from 'electron';

import { persistence } from '../../persistence';
import { requestWindowsUserVerification } from '../../utils/windows-user-verification';

import {
  clearSessionLockDisabledPreference,
  getAuthStatus,
  getUnlockKeyFormat,
  restoreSessionLockDisabledForLegacyKeyOnly,
} from './auth';
import { getMasterKey, isUnlocked, setMasterKey } from './context';
import { openMasterKeyFromOsUnlock, sealMasterKeyForOsUnlock } from './os-unlock-crypto';

const META_OS_UNLOCK_BLOB = 'security:osUnlockBlob';
const KEYTAR_SERVICE = 'com.liberalpracticemanager.desktop';
const KEYTAR_ACCOUNT = 'os-unlock-dek-v1';
const MASTER_KEY_BYTES = 32;

type KeytarModule = typeof import('keytar');

/**
 * Node's `import('keytar')` often exposes only `default` (full API) plus a subset of
 * named exports (e.g. `getPassword`). `setPassword` / `deletePassword` may live only on
 * `default`, which caused `deletePassword is not a function` in cleanup paths.
 */
const loadKeytar = async (): Promise<KeytarModule> => {
  const mod = (await import('keytar')) as { default?: KeytarModule } & KeytarModule;
  if (mod.default && typeof mod.default.setPassword === 'function') {
    return mod.default;
  }
  if (typeof mod.setPassword === 'function') {
    return mod;
  }
  throw new Error('Failed to load keytar (native module unavailable or incompatible).');
};

export const isOsUnlockSupportedByPlatform = (): boolean => {
  if (process.platform === 'darwin') {
    return systemPreferences.canPromptTouchID();
  }
  if (process.platform === 'win32') {
    return true;
  }
  return false;
};

export const isOsUnlockConfigured = (): boolean => {
  const blob = persistence.getMetaValue(META_OS_UNLOCK_BLOB);
  return typeof blob === 'string' && blob.length > 0;
};

const requestOsUserPresence = async (reason: string): Promise<void> => {
  if (process.platform === 'darwin') {
    await systemPreferences.promptTouchID(reason);
    return;
  }
  if (process.platform === 'win32') {
    await requestWindowsUserVerification(reason);
    return;
  }
  throw new Error('OS_UNLOCK_NOT_AVAILABLE');
};

export const enableOsUnlock = async (): Promise<void> => {
  if (!isUnlocked()) {
    throw new Error('Application must be unlocked to enable OS unlock.');
  }
  if (!isOsUnlockSupportedByPlatform()) {
    throw new Error('OS_UNLOCK_NOT_AVAILABLE');
  }
  if (isOsUnlockConfigured()) {
    throw new Error('OS unlock is already enabled.');
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded.');
  }
  if (getUnlockKeyFormat() === 'none') {
    throw new Error('Security storage is unreadable; fix unlock before enabling OS unlock.');
  }
  const dek = crypto.randomBytes(MASTER_KEY_BYTES);
  const blob = sealMasterKeyForOsUnlock(Buffer.from(masterKey), dek);
  const keytar = await loadKeytar();
  try {
    await keytar.setPassword(KEYTAR_SERVICE, KEYTAR_ACCOUNT, dek.toString('base64'));
    persistence.setMetaValue(META_OS_UNLOCK_BLOB, blob);
    clearSessionLockDisabledPreference();
  } catch (error) {
    await keytar.deletePassword(KEYTAR_SERVICE, KEYTAR_ACCOUNT).catch(() => undefined);
    persistence.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_OS_UNLOCK_BLOB]);
    throw error;
  }
};

export const disableOsUnlock = async (): Promise<void> => {
  if (!isUnlocked()) {
    throw new Error('Application must be unlocked to disable OS unlock.');
  }
  const keytar = await loadKeytar();
  await keytar.deletePassword(KEYTAR_SERVICE, KEYTAR_ACCOUNT).catch(() => undefined);
  persistence.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_OS_UNLOCK_BLOB]);
  restoreSessionLockDisabledForLegacyKeyOnly();
};

export const unlockWithOsVerification = async (reason: string): Promise<void> => {
  if (getAuthStatus() === 'uninitialized') {
    throw new Error('Security is not initialized yet.');
  }
  if (isUnlocked()) {
    return;
  }
  if (!isOsUnlockConfigured()) {
    throw new Error('OS_UNLOCK_NOT_ENABLED');
  }
  if (!isOsUnlockSupportedByPlatform()) {
    throw new Error('OS_UNLOCK_NOT_AVAILABLE');
  }
  const blob = persistence.getMetaValue(META_OS_UNLOCK_BLOB);
  if (!blob) {
    throw new Error('OS_UNLOCK_NOT_ENABLED');
  }
  await requestOsUserPresence(reason);
  const keytar = await loadKeytar();
  const dekB64 = await keytar.getPassword(KEYTAR_SERVICE, KEYTAR_ACCOUNT);
  if (!dekB64) {
    throw new Error('OS_UNLOCK_KEY_MISSING');
  }
  const dek = Buffer.from(dekB64, 'base64');
  const masterKey = openMasterKeyFromOsUnlock(blob, dek);
  setMasterKey(masterKey);
};

export const getOsUnlockUiState = (): { supported: boolean; enabled: boolean } => {
  return {
    supported: isOsUnlockSupportedByPlatform(),
    enabled: isOsUnlockConfigured(),
  };
};
