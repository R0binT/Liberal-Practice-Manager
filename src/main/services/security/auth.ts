import { safeStorage } from 'electron';

import { MIN_APP_PASSWORD_LENGTH } from '@practice-manager/shared';

import { dbManager } from '../data';

import { clearMasterKey, getMasterKey, isUnlocked, setMasterKey } from './context';
import { createMasterKey } from './crypto';
import {
  isPasswordWrappedPayload,
  unwrapMasterKeyWithPassword,
  wrapMasterKeyWithPassword,
} from './key-wrap';

const META_SECURITY_ENCRYPTED = 'security:encrypted';
const META_SECURITY_MASTER_KEY = 'security:masterKey';

const MASTER_KEY_BYTES = 32;

export type AuthStatus = 'uninitialized' | 'locked' | 'unlocked';

export type UnlockKeyFormat = 'none' | 'legacy' | 'password';

export { MIN_APP_PASSWORD_LENGTH };

export function validateAppPasswordOrThrow(password: string): void {
  if (password.length < MIN_APP_PASSWORD_LENGTH) {
    throw new Error('APP_PASSWORD_TOO_SHORT');
  }
}

function getStoredMasterKeyCiphertext(): string | undefined {
  return dbManager.getMetaValue(META_SECURITY_MASTER_KEY);
}

function isEncryptionInitialized(): boolean {
  return dbManager.getMetaValue(META_SECURITY_ENCRYPTED) === 'true';
}

function encodeCiphertextForStorage(value: Buffer): string {
  return value.toString('base64');
}

function decodeCiphertextFromStorage(value: string): Buffer {
  return Buffer.from(value, 'base64');
}

function ensureSafeStorageAvailable(): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure storage is not available on this system.');
  }
}

function persistInnerPayloadBase64(innerPayloadBase64: string): void {
  ensureSafeStorageAvailable();
  const encrypted = safeStorage.encryptString(innerPayloadBase64);
  dbManager.setMetaValue(META_SECURITY_MASTER_KEY, encodeCiphertextForStorage(encrypted));
}

function loadInnerPayloadBase64String(): string {
  ensureSafeStorageAvailable();
  const encryptedFromMeta = getStoredMasterKeyCiphertext();
  if (!encryptedFromMeta) {
    throw new Error('No stored master key found.');
  }
  return safeStorage.decryptString(decodeCiphertextFromStorage(encryptedFromMeta));
}

function persistPasswordWrappedMasterKey(masterKey: Buffer, password: string): void {
  validateAppPasswordOrThrow(password);
  const wrapped = wrapMasterKeyWithPassword(masterKey, password);
  persistInnerPayloadBase64(wrapped.toString('base64'));
}

function loadMasterKeyFromStorage(appPassword?: string): Buffer {
  const inner = loadInnerPayloadBase64String();
  const decoded = Buffer.from(inner, 'base64');
  if (isPasswordWrappedPayload(decoded)) {
    if (appPassword === undefined || appPassword.length === 0) {
      throw new Error('APP_PASSWORD_REQUIRED');
    }
    validateAppPasswordOrThrow(appPassword);
    return unwrapMasterKeyWithPassword(decoded, appPassword);
  }
  if (decoded.length === MASTER_KEY_BYTES) {
    return decoded;
  }
  throw new Error('Invalid master key storage format.');
}

export function getAuthStatus(): AuthStatus {
  if (!getStoredMasterKeyCiphertext() || !isEncryptionInitialized()) {
    return 'uninitialized';
  }
  return isUnlocked() ? 'unlocked' : 'locked';
}

/**
 * Detects how the master key is stored (without loading it into session memory).
 * Uses OS secure storage to read the inner payload envelope.
 */
export function getUnlockKeyFormat(): UnlockKeyFormat {
  if (!getStoredMasterKeyCiphertext() || !isEncryptionInitialized()) {
    return 'none';
  }
  try {
    const inner = loadInnerPayloadBase64String();
    const decoded = Buffer.from(inner, 'base64');
    if (isPasswordWrappedPayload(decoded)) {
      return 'password';
    }
    if (decoded.length === MASTER_KEY_BYTES) {
      return 'legacy';
    }
    return 'none';
  } catch {
    return 'none';
  }
}

export async function setupSecurity(appPassword: string): Promise<void> {
  if (getAuthStatus() !== 'uninitialized') {
    throw new Error('Security has already been initialized.');
  }
  validateAppPasswordOrThrow(appPassword);
  const masterKey = createMasterKey();
  try {
    persistPasswordWrappedMasterKey(masterKey, appPassword);
    setMasterKey(masterKey);
    await dbManager.migrateSensitiveDataToEncrypted();
    dbManager.setMetaValue(META_SECURITY_ENCRYPTED, 'true');
  } catch (error) {
    clearMasterKey();
    dbManager.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_SECURITY_MASTER_KEY]);
    dbManager.setMetaValue(META_SECURITY_ENCRYPTED, 'false');
    throw error;
  }
}

export function unlockSecurity(appPassword?: string): void {
  const status = getAuthStatus();
  if (status === 'uninitialized') {
    throw new Error('Security is not initialized yet.');
  }
  if (isUnlocked()) {
    return;
  }
  const masterKey = loadMasterKeyFromStorage(appPassword);
  setMasterKey(masterKey);
}

export function lockSecurity(): void {
  clearMasterKey();
}

/**
 * Re-wraps the current in-memory master key with an app password (legacy → password).
 * Caller must be unlocked.
 */
export function migrateLegacyToAppPassword(appPassword: string): void {
  if (!isUnlocked()) {
    throw new Error('Application must be unlocked to add an app password.');
  }
  if (getUnlockKeyFormat() !== 'legacy') {
    throw new Error('Migration only applies to legacy key storage.');
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded.');
  }
  persistPasswordWrappedMasterKey(masterKey, appPassword);
}

/**
 * Re-wraps with a new password while unlocked.
 */
export function changeAppPassword(newPassword: string): void {
  if (!isUnlocked()) {
    throw new Error('Application must be unlocked to change the app password.');
  }
  if (getUnlockKeyFormat() !== 'password') {
    throw new Error('App password is not enabled for this database.');
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded.');
  }
  persistPasswordWrappedMasterKey(masterKey, newPassword);
}
