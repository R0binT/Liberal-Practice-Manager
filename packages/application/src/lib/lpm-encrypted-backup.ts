import crypto from 'node:crypto';

export const LPM_BACKUP_MAGIC = Buffer.from('LPM1', 'utf8');
export const LPM_BACKUP_FILE_EXTENSION = 'lpm-backup';

const SALT_BYTES = 16;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const KEY_BYTES = 32;

const SCRYPT_PARAMS = {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
} as const;

const HEADER_BYTES = LPM_BACKUP_MAGIC.length + SALT_BYTES + IV_BYTES;

export class LpmBackupPasswordError extends Error {
  public constructor() {
    super('LPM_BACKUP_PASSWORD_INVALID');
    this.name = 'LpmBackupPasswordError';
  }
}

function deriveBackupKey(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, KEY_BYTES, SCRYPT_PARAMS);
}

export function isLpmBackupPayload(buffer: Buffer): boolean {
  return (
    buffer.length >= HEADER_BYTES + GCM_TAG_BYTES + 1 &&
    buffer.subarray(0, LPM_BACKUP_MAGIC.length).equals(LPM_BACKUP_MAGIC)
  );
}

export function encryptLpmBackupUtf8(plaintextUtf8: string, password: string): Buffer {
  if (password.trim().length === 0) {
    throw new Error('LPM_BACKUP_PASSWORD_REQUIRED');
  }
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const key = deriveBackupKey(password, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextUtf8, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([LPM_BACKUP_MAGIC, salt, iv, ciphertext, tag]);
}

export function decryptLpmBackupUtf8(encrypted: Buffer, password: string): string {
  if (password.trim().length === 0) {
    throw new Error('LPM_BACKUP_PASSWORD_REQUIRED');
  }
  if (!isLpmBackupPayload(encrypted)) {
    throw new Error('LPM_BACKUP_INVALID_FORMAT');
  }
  let offset = LPM_BACKUP_MAGIC.length;
  const salt = encrypted.subarray(offset, offset + SALT_BYTES);
  offset += SALT_BYTES;
  const iv = encrypted.subarray(offset, offset + IV_BYTES);
  offset += IV_BYTES;
  const ciphertextAndTag = encrypted.subarray(offset);
  if (ciphertextAndTag.length < GCM_TAG_BYTES + 1) {
    throw new Error('LPM_BACKUP_INVALID_FORMAT');
  }
  const tagStart = ciphertextAndTag.length - GCM_TAG_BYTES;
  const ciphertext = ciphertextAndTag.subarray(0, tagStart);
  const authTag = ciphertextAndTag.subarray(tagStart);
  const key = deriveBackupKey(password, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new LpmBackupPasswordError();
  }
}