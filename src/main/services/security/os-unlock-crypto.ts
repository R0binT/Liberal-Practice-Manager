/**
 * AES-256-GCM seal/open for OS-unlock master key blob (pure crypto, testable without Electron).
 */

import crypto from 'node:crypto';

const IV_BYTES = 12;
const TAG_BYTES = 16;
const MASTER_KEY_BYTES = 32;

export const sealMasterKeyForOsUnlock = (masterKey: Buffer, dek: Buffer): string => {
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error('Invalid master key length for OS unlock.');
  }
  if (dek.length !== MASTER_KEY_BYTES) {
    throw new Error('Invalid OS unlock key length.');
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ciphertext = Buffer.concat([cipher.update(masterKey), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, ciphertext, tag]).toString('base64');
};

export const openMasterKeyFromOsUnlock = (blob: string, dek: Buffer): Buffer => {
  const raw = Buffer.from(blob, 'base64');
  if (raw.length < IV_BYTES + TAG_BYTES + 1) {
    throw new Error('Invalid OS unlock payload.');
  }
  const iv = raw.subarray(0, IV_BYTES);
  const tag = raw.subarray(raw.length - TAG_BYTES);
  const ciphertext = raw.subarray(IV_BYTES, raw.length - TAG_BYTES);
  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, iv);
  decipher.setAuthTag(tag);
  const masterKey = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error('Decrypted master key has invalid length.');
  }
  return masterKey;
};
