/**
 * Cryptographic service for GDPR-compliant field-level encryption and authentication.
 *
 * Uses Node's built-in `crypto` module:
 * - AES-256-GCM for field encryption
 * - PBKDF2 for encryption key derivation from password/PIN
 * - scrypt for password/PIN hash verification
 */

import crypto from 'node:crypto';

/** Encrypted value format: base64(iv):base64(authTag):base64(ciphertext) */
const ENCRYPTED_SEPARATOR = ':';
const ENCRYPTED_PARTS = 3;

/** PBKDF2 parameters for key derivation */
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEY_LENGTH = 32; // 256 bits for AES-256
const PBKDF2_DIGEST = 'sha512';

/** scrypt parameters for password hashing */
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_COST = 16384; // N
const SCRYPT_BLOCK_SIZE = 8; // r
const SCRYPT_PARALLELISM = 1; // p

/** AES-256-GCM parameters */
const AES_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits recommended for GCM
const AUTH_TAG_LENGTH = 16; // 128 bits

/** Salt length */
const SALT_LENGTH = 32; // 256 bits

/** Canary plaintext used to verify decryption key correctness */
const CANARY_PLAINTEXT = 'GDPR_CANARY_2024';

class CryptoService {
  private sessionKey: Buffer | null = null;

  /**
   * Generate a cryptographically secure random salt.
   */
  generateSalt(): Buffer {
    return crypto.randomBytes(SALT_LENGTH);
  }

  /**
   * Derive an encryption key from a password/PIN using PBKDF2.
   */
  deriveKey(credential: string, salt: Buffer): Buffer {
    return crypto.pbkdf2Sync(
      credential,
      salt,
      PBKDF2_ITERATIONS,
      PBKDF2_KEY_LENGTH,
      PBKDF2_DIGEST
    );
  }

  /**
   * Hash a password/PIN using scrypt for authentication verification.
   */
  hashPassword(credential: string, salt: Buffer): string {
    const hash = crypto.scryptSync(credential, salt, SCRYPT_KEY_LENGTH, {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK_SIZE,
      p: SCRYPT_PARALLELISM,
    });
    return hash.toString('base64');
  }

  /**
   * Verify a password/PIN against a stored hash.
   */
  verifyPassword(credential: string, salt: Buffer, storedHash: string): boolean {
    const hash = this.hashPassword(credential, salt);
    return crypto.timingSafeEqual(
      Buffer.from(hash, 'base64'),
      Buffer.from(storedHash, 'base64')
    );
  }

  /**
   * Encrypt a plaintext string using AES-256-GCM.
   * Returns format: base64(iv):base64(authTag):base64(ciphertext)
   */
  encrypt(plaintext: string, key: Buffer): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });

    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(ENCRYPTED_SEPARATOR);
  }

  /**
   * Decrypt an encrypted string using AES-256-GCM.
   * Expects format: base64(iv):base64(authTag):base64(ciphertext)
   */
  decrypt(encrypted: string, key: Buffer): string {
    const parts = encrypted.split(ENCRYPTED_SEPARATOR);
    if (parts.length !== ENCRYPTED_PARTS) {
      throw new Error('Invalid encrypted value format');
    }

    const iv = Buffer.from(parts[0], 'base64');
    const authTag = Buffer.from(parts[1], 'base64');
    const ciphertext = Buffer.from(parts[2], 'base64');

    const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH,
    });
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  /**
   * Encrypt a field value if it is not null/undefined/empty.
   * Returns null if input is null/undefined/empty.
   */
  encryptField(value: string | null | undefined, key: Buffer): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return this.encrypt(value, key);
  }

  /**
   * Decrypt a field value. If the value doesn't look like an encrypted value
   * (not in iv:tag:ciphertext format), returns it as-is to support migration
   * from unencrypted to encrypted data.
   */
  decryptField(value: string | null | undefined, key: Buffer): string | undefined {
    if (value === null || value === undefined || value === '') {
      return undefined;
    }

    // Check if value looks like encrypted format
    if (this.isEncrypted(value)) {
      try {
        return this.decrypt(value, key);
      } catch {
        // If decryption fails, return as-is (may be unencrypted legacy data)
        return value;
      }
    }

    // Not encrypted, return as-is (legacy unencrypted data)
    return value;
  }

  /**
   * Check if a value appears to be in encrypted format.
   */
  isEncrypted(value: string): boolean {
    const parts = value.split(ENCRYPTED_SEPARATOR);
    if (parts.length !== ENCRYPTED_PARTS) return false;
    // Each part should be valid base64 and reasonable length
    try {
      const iv = Buffer.from(parts[0], 'base64');
      const tag = Buffer.from(parts[1], 'base64');
      return iv.length === IV_LENGTH && tag.length === AUTH_TAG_LENGTH;
    } catch {
      return false;
    }
  }

  /**
   * Create a canary value that can be used to verify the decryption key.
   */
  createCanary(key: Buffer): string {
    return this.encrypt(CANARY_PLAINTEXT, key);
  }

  /**
   * Verify a decryption key by decrypting the canary value.
   */
  verifyCanary(canary: string, key: Buffer): boolean {
    try {
      const decrypted = this.decrypt(canary, key);
      return decrypted === CANARY_PLAINTEXT;
    } catch {
      return false;
    }
  }

  /**
   * Encrypt a full JSON payload (for encrypted exports).
   */
  encryptPayload(jsonString: string, password: string): string {
    const salt = this.generateSalt();
    const key = this.deriveKey(password, salt);
    const encrypted = this.encrypt(jsonString, key);
    // Prepend salt so we can derive the key on import
    return salt.toString('base64') + ENCRYPTED_SEPARATOR + encrypted;
  }

  /**
   * Decrypt a full JSON payload (for encrypted imports).
   */
  decryptPayload(encryptedPayload: string, password: string): string {
    const firstSep = encryptedPayload.indexOf(ENCRYPTED_SEPARATOR);
    if (firstSep === -1) throw new Error('Invalid encrypted payload format');

    const salt = Buffer.from(encryptedPayload.substring(0, firstSep), 'base64');
    const encrypted = encryptedPayload.substring(firstSep + 1);
    const key = this.deriveKey(password, salt);
    return this.decrypt(encrypted, key);
  }

  // --- Session key management ---

  /**
   * Set the session encryption key (called after successful authentication).
   */
  setSessionKey(key: Buffer): void {
    this.sessionKey = key;
  }

  /**
   * Get the session encryption key.
   */
  getSessionKey(): Buffer | null {
    return this.sessionKey;
  }

  /**
   * Clear the session key (called on lock/logout).
   */
  clearSessionKey(): void {
    if (this.sessionKey) {
      // Zero out the key buffer for security
      this.sessionKey.fill(0);
      this.sessionKey = null;
    }
  }

  /**
   * Check if a session key is currently set.
   */
  hasSessionKey(): boolean {
    return this.sessionKey !== null;
  }
}

export const cryptoService = new CryptoService();
