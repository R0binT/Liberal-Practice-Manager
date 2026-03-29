import crypto from 'node:crypto';

import { getMasterKey } from './context';

const ENCRYPTION_PREFIX = 'enc:v1:';
const DETERMINISTIC_ENCRYPTION_PREFIX = 'encd:v1:';
const IV_BYTES = 12;
const MASTER_KEY_BYTES = 32;

function toBase64(value: Buffer): string {
  return value.toString('base64');
}

function fromBase64(value: string): Buffer {
  return Buffer.from(value, 'base64');
}

export function createMasterKey(): Buffer {
  return crypto.randomBytes(MASTER_KEY_BYTES);
}

export function isEncryptedValue(value: string): boolean {
  return value.startsWith(ENCRYPTION_PREFIX) || value.startsWith(DETERMINISTIC_ENCRYPTION_PREFIX);
}

function deriveDeterministicIv(value: string, masterKey: Buffer): Buffer {
  return crypto
    .createHmac('sha256', masterKey)
    .update(value, 'utf8')
    .digest()
    .subarray(0, IV_BYTES);
}

export function encryptText(value: string): string {
  if (isEncryptedValue(value)) {
    return value;
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded');
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTION_PREFIX}${toBase64(iv)}:${toBase64(encrypted)}:${toBase64(authTag)}`;
}

export function decryptText(value: string): string {
  if (!value.startsWith(ENCRYPTION_PREFIX) && !value.startsWith(DETERMINISTIC_ENCRYPTION_PREFIX)) {
    return value;
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded');
  }
  const payload = value.startsWith(DETERMINISTIC_ENCRYPTION_PREFIX)
    ? value.slice(DETERMINISTIC_ENCRYPTION_PREFIX.length)
    : value.slice(ENCRYPTION_PREFIX.length);
  const [ivB64, encryptedB64, authTagB64] = payload.split(':');
  if (!ivB64 || !encryptedB64 || !authTagB64) {
    throw new Error('Invalid encrypted payload format');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, fromBase64(ivB64));
  decipher.setAuthTag(fromBase64(authTagB64));
  const decrypted = Buffer.concat([
    decipher.update(fromBase64(encryptedB64)),
    decipher.final(),
  ]).toString('utf8');
  return decrypted;
}

export function encryptDeterministicText(value: string): string {
  if (isEncryptedValue(value)) {
    return value;
  }
  const masterKey = getMasterKey();
  if (!masterKey) {
    throw new Error('Master key is not loaded');
  }
  const iv = deriveDeterministicIv(value, masterKey);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${DETERMINISTIC_ENCRYPTION_PREFIX}${toBase64(iv)}:${toBase64(encrypted)}:${toBase64(authTag)}`;
}

export function encryptOptionalDeterministicText(value: string | undefined | null): string | null {
  if (value == null) {
    return null;
  }
  return encryptDeterministicText(value);
}

export function encryptOptionalText(value: string | undefined | null): string | null {
  if (value == null) {
    return null;
  }
  return encryptText(value);
}

export function decryptOptionalText(value: string | undefined | null): string | undefined {
  if (value == null) {
    return undefined;
  }
  return decryptText(value);
}
