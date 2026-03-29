import crypto from 'node:crypto';

/** Versioned magic so legacy 32-byte payloads are never misread as wrapped. */
export const KEY_WRAP_MAGIC = Buffer.from('PMW2', 'utf8');

const SALT_BYTES = 16;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const MASTER_KEY_BYTES = 32;
const WRAPPED_MIN_BYTES =
  KEY_WRAP_MAGIC.length + SALT_BYTES + IV_BYTES + GCM_TAG_BYTES + MASTER_KEY_BYTES;

const SCRYPT_PARAMS = {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
} as const;

export function deriveKeyFromPassword(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, MASTER_KEY_BYTES, SCRYPT_PARAMS);
}

/**
 * Wraps a 32-byte master key with a password (scrypt + AES-256-GCM).
 * Layout: magic | salt | iv | ciphertext+tag (GCM appends tag in our concat).
 */
export function wrapMasterKeyWithPassword(masterKey: Buffer, password: string): Buffer {
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error('Master key must be 32 bytes.');
  }
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const derived = deriveKeyFromPassword(password, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', derived, iv);
  const encrypted = Buffer.concat([cipher.update(masterKey), cipher.final()]);
  const authTag = cipher.getAuthTag();
  if (authTag.length !== GCM_TAG_BYTES) {
    throw new Error('Unexpected GCM tag length.');
  }
  return Buffer.concat([KEY_WRAP_MAGIC, salt, iv, encrypted, authTag]);
}

/**
 * Unwraps master key; throws if password is wrong or payload is corrupt.
 */
export function unwrapMasterKeyWithPassword(wrapped: Buffer, password: string): Buffer {
  if (wrapped.length < WRAPPED_MIN_BYTES) {
    throw new Error('Invalid wrapped key length.');
  }
  if (!wrapped.subarray(0, KEY_WRAP_MAGIC.length).equals(KEY_WRAP_MAGIC)) {
    throw new Error('Invalid wrapped key magic.');
  }
  let offset = KEY_WRAP_MAGIC.length;
  const salt = wrapped.subarray(offset, offset + SALT_BYTES);
  offset += SALT_BYTES;
  const iv = wrapped.subarray(offset, offset + IV_BYTES);
  offset += IV_BYTES;
  const ciphertextAndTag = wrapped.subarray(offset);
  if (ciphertextAndTag.length < GCM_TAG_BYTES + 1) {
    throw new Error('Invalid wrapped ciphertext.');
  }
  const tagStart = ciphertextAndTag.length - GCM_TAG_BYTES;
  const ciphertext = ciphertextAndTag.subarray(0, tagStart);
  const authTag = ciphertextAndTag.subarray(tagStart);
  const derived = deriveKeyFromPassword(password, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', derived, iv);
  decipher.setAuthTag(authTag);
  try {
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (plain.length !== MASTER_KEY_BYTES) {
      throw new Error('Invalid unwrapped key length.');
    }
    return plain;
  } catch {
    throw new Error('APP_PASSWORD_INVALID');
  }
}

export function isPasswordWrappedPayload(decodedInner: Buffer): boolean {
  return (
    decodedInner.length >= WRAPPED_MIN_BYTES &&
    decodedInner.subarray(0, KEY_WRAP_MAGIC.length).equals(KEY_WRAP_MAGIC)
  );
}
