import { MIN_APP_PASSWORD_LENGTH } from '@practice-manager/shared';
import { safeStorage } from 'electron';

import { persistence } from '../../persistence';

import { clearMasterKey, getMasterKey, isUnlocked, setMasterKey } from './context';
import { createMasterKey } from './crypto';
import {
  isPasswordWrappedPayload,
  unwrapMasterKeyWithPassword,
  wrapMasterKeyWithPassword,
} from './key-wrap';

const META_SECURITY_ENCRYPTED = 'security:encrypted';
const META_SECURITY_MASTER_KEY = 'security:masterKey';
const META_SESSION_LOCK_DISABLED = 'security:sessionLockDisabled';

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
  return persistence.getMetaValue(META_SECURITY_MASTER_KEY);
}

function isEncryptionInitialized(): boolean {
  return persistence.getMetaValue(META_SECURITY_ENCRYPTED) === 'true';
}

export function isSessionLockDisabled(): boolean {
  return persistence.getMetaValue(META_SESSION_LOCK_DISABLED) === 'true';
}

export function clearSessionLockDisabledPreference(): void {
  persistence.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_SESSION_LOCK_DISABLED]);
}

/**
 * Legacy master keys decrypt from OS secure storage without an app password.
 * After system unlock (Windows Hello / Touch ID) is turned off, leaving session
 * lock enabled would still show a lock screen that unlocks with no real check.
 */
export function restoreSessionLockDisabledForLegacyKeyOnly(): void {
  if (!isEncryptionInitialized()) {
    return;
  }
  if (getUnlockKeyFormat() !== 'legacy') {
    return;
  }
  persistence.setMetaValue(META_SESSION_LOCK_DISABLED, 'true');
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
  persistence.setMetaValue(META_SECURITY_MASTER_KEY, encodeCiphertextForStorage(encrypted));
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

function persistRawMasterKey(masterKey: Buffer): void {
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error('Invalid master key length.');
  }
  persistInnerPayloadBase64(masterKey.toString('base64'));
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

function computeAuthStatus(): AuthStatus {
  if (!getStoredMasterKeyCiphertext() || !isEncryptionInitialized()) {
    return 'uninitialized';
  }
  return isUnlocked() ? 'unlocked' : 'locked';
}

export function tryAutoUnlockIfSessionLockDisabled(): void {
  if (!isEncryptionInitialized() || !isSessionLockDisabled()) {
    return;
  }
  if (isUnlocked()) {
    return;
  }
  try {
    loadAndSetMasterKey(undefined);
  } catch {
    /* safeStorage or corrupt DB — stay locked until user fixes storage */
  }
}

function loadAndSetMasterKey(appPassword?: string): void {
  const masterKey = loadMasterKeyFromStorage(appPassword);
  setMasterKey(masterKey);
}

export function getAuthStatus(): AuthStatus {
  tryAutoUnlockIfSessionLockDisabled();
  return computeAuthStatus();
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
  if (computeAuthStatus() !== 'uninitialized') {
    throw new Error('Security has already been initialized.');
  }
  validateAppPasswordOrThrow(appPassword);
  const masterKey = createMasterKey();
  try {
    persistPasswordWrappedMasterKey(masterKey, appPassword);
    setMasterKey(masterKey);
    await persistence.migrateSensitiveDataToEncrypted();
    persistence.setMetaValue(META_SECURITY_ENCRYPTED, 'true');
    clearSessionLockDisabledPreference();
  } catch (error) {
    clearMasterKey();
    persistence.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_SECURITY_MASTER_KEY]);
    persistence.setMetaValue(META_SECURITY_ENCRYPTED, 'false');
    clearSessionLockDisabledPreference();
    throw error;
  }
}

/**
 * Initializes encryption using OS secure storage only (no app password, no session lock).
 * Data stays protected at rest by the platform keychain; the app does not require unlock steps.
 */
export async function setupSecurityWithoutSessionLock(): Promise<void> {
  if (computeAuthStatus() !== 'uninitialized') {
    throw new Error('Security has already been initialized.');
  }
  ensureSafeStorageAvailable();
  const masterKey = createMasterKey();
  try {
    persistRawMasterKey(masterKey);
    setMasterKey(masterKey);
    await persistence.migrateSensitiveDataToEncrypted();
    persistence.setMetaValue(META_SECURITY_ENCRYPTED, 'true');
    persistence.setMetaValue(META_SESSION_LOCK_DISABLED, 'true');
  } catch (error) {
    clearMasterKey();
    persistence.runRawUpdate('DELETE FROM meta WHERE key = ?', [META_SECURITY_MASTER_KEY]);
    persistence.setMetaValue(META_SECURITY_ENCRYPTED, 'false');
    clearSessionLockDisabledPreference();
    throw error;
  }
}

export function unlockSecurity(appPassword?: string): void {
  if (computeAuthStatus() === 'uninitialized') {
    throw new Error('Security is not initialized yet.');
  }
  if (isUnlocked()) {
    return;
  }
  loadAndSetMasterKey(appPassword);
}

export function lockSecurity(): void {
  if (isSessionLockDisabled()) {
    return;
  }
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
  clearSessionLockDisabledPreference();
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
