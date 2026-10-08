import crypto from 'node:crypto';

import { getMasterKey } from '../security/context';

const SQLCIPHER_KEY_INFO = 'sqlcipher-database-encryption-key';

/**
 * Derives a hex-encoded SQLCipher key from the application master key.
 * Uses HKDF-SHA256 to derive a 32-byte key, then formats it as a 64-char hex string
 * prefixed with "x'" for SQLCipher's raw key format.
 *
 * Returns undefined if the master key is not loaded (security not initialized).
 */
export function deriveSqlCipherKey(): string | undefined {
  const masterKey = getMasterKey();
  if (!masterKey) {
    return undefined;
  }
  const derived = crypto.hkdfSync('sha256', masterKey, '', SQLCIPHER_KEY_INFO, 32);
  return `x'${Buffer.from(derived).toString('hex')}'`;
}

/**
 * SQLCipher expects the raw key as a quoted string, not a blob literal.
 * `PRAGMA key = "x'abcd'"` is valid. `PRAGMA key = x'abcd'` is a syntax error.
 */
export function sqlCipherKeyPragma(statement: 'key' | 'rekey', rawKey: string): string {
  return `${statement} = "${rawKey}"`;
}

/**
 * Checks if the master key is available for SQLCipher encryption.
 */
export function isSqlCipherKeyAvailable(): boolean {
  return getMasterKey() !== null;
}
