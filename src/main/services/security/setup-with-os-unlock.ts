/**
 * One-time setup that enables OS unlock and then unlocks using the OS verifier.
 *
 * This is used on first launch so the user can choose "OS unlock" instead of an app password.
 */

import { safeStorage } from 'electron';

import { dbManager } from '../data';

import { clearSessionLockDisabledPreference } from './auth';
import { clearMasterKey, setMasterKey } from './context';
import { createMasterKey } from './crypto';
import { enableOsUnlock, unlockWithOsVerification } from './os-unlock';

const META_SECURITY_ENCRYPTED = 'security:encrypted';
const META_SECURITY_MASTER_KEY = 'security:masterKey';

const MASTER_KEY_BYTES = 32;

function validateSafeStorageAvailable(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure storage is not available on this system.');
  }
}

function encodeCiphertextForStorage(value: Buffer): string {
  return value.toString('base64');
}

function persistRawMasterKeyToSafeStorage(masterKey: Buffer): void {
  validateSafeStorageAvailable();
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error('Invalid master key length.');
  }
  const innerPayloadBase64 = masterKey.toString('base64');
  const encrypted = safeStorage.encryptString(innerPayloadBase64) as Buffer;
  dbManager.setMetaValue(META_SECURITY_MASTER_KEY, encodeCiphertextForStorage(encrypted));
}

export async function setupWithOsUnlockAndUnlock(reason: string): Promise<void> {
  // If already initialized, do not re-run one-time setup.
  const storedEncrypted = dbManager.getMetaValue(META_SECURITY_ENCRYPTED);
  const storedMasterKeyCipher = dbManager.getMetaValue(META_SECURITY_MASTER_KEY);
  if (storedEncrypted === 'true' && typeof storedMasterKeyCipher === 'string') {
    throw new Error('Security has already been initialized.');
  }

  const masterKey = createMasterKey();
  clearMasterKey();
  setMasterKey(masterKey);

  try {
    // Persist master key into OS secure storage as "legacy" (raw 32 bytes) so
    // the renderer can show OS-unlock-only UI and we can avoid app password at first launch.
    persistRawMasterKeyToSafeStorage(Buffer.from(masterKey));

    // Mark encryption initialized so enableOsUnlock / OS unlock format detection work.
    dbManager.setMetaValue(META_SECURITY_ENCRYPTED, 'true');

    await dbManager.migrateSensitiveDataToEncrypted();

    // Create OS-unlock blob + keytar DEK.
    await enableOsUnlock();

    // Force a real OS verification prompt for unlock.
    clearMasterKey();
    await unlockWithOsVerification(reason);
    clearSessionLockDisabledPreference();
  } catch (error) {
    clearMasterKey();
    // Best-effort cleanup of partially written meta.
    dbManager.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_SECURITY_MASTER_KEY]);
    dbManager.setMetaValue(META_SECURITY_ENCRYPTED, 'false');
    clearSessionLockDisabledPreference();
    throw error;
  }
}
