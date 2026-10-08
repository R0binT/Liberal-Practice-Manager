import crypto from 'node:crypto';

import { createMasterKey } from '../crypto';
import {
  deriveKeyFromPassword,
  isPasswordWrappedPayload,
  unwrapMasterKeyWithPassword,
  KEY_WRAP_MAGIC,
  wrapMasterKeyWithPassword,
} from '../key-wrap';

describe('key-wrap', () => {
  const password = 'correct-horse-battery-staple';

  it('round-trips master key with password', () => {
    const masterKey = createMasterKey();
    const wrapped = wrapMasterKeyWithPassword(masterKey, password);
    expect(isPasswordWrappedPayload(wrapped)).toBe(true);
    expect(wrapped.subarray(0, 4).equals(KEY_WRAP_MAGIC)).toBe(true);
    const out = unwrapMasterKeyWithPassword(wrapped, password);
    expect(out.equals(masterKey)).toBe(true);
  });

  it('rejects wrong password', () => {
    const masterKey = createMasterKey();
    const wrapped = wrapMasterKeyWithPassword(masterKey, password);
    expect(() => unwrapMasterKeyWithPassword(wrapped, 'wrong-password-here')).toThrow(
      'APP_PASSWORD_INVALID'
    );
  });

  it('produces distinct ciphertext for same key and password (random salt/iv)', () => {
    const masterKey = createMasterKey();
    const a = wrapMasterKeyWithPassword(masterKey, password);
    const b = wrapMasterKeyWithPassword(masterKey, password);
    expect(a.equals(b)).toBe(false);
    expect(unwrapMasterKeyWithPassword(a, password).equals(masterKey)).toBe(true);
    expect(unwrapMasterKeyWithPassword(b, password).equals(masterKey)).toBe(true);
  });

  it('does not treat 32-byte buffer as wrapped without magic', () => {
    const raw = crypto.randomBytes(32);
    expect(isPasswordWrappedPayload(raw)).toBe(false);
  });

  it('rejects a master key that is not 32 bytes', () => {
    expect(() => wrapMasterKeyWithPassword(crypto.randomBytes(16), password)).toThrow(
      'Master key must be 32 bytes.'
    );
  });

  it('rejects an unexpected GCM tag length', () => {
    const fakeCipher = {
      update: (data: Buffer): Buffer => Buffer.from(data),
      final: (): Buffer => Buffer.alloc(0),
      getAuthTag: (): Buffer => Buffer.alloc(8),
    };
    jest
      .spyOn(crypto, 'createCipheriv')
      .mockReturnValue(fakeCipher as unknown as ReturnType<typeof crypto.createCipheriv>);
    expect(() => wrapMasterKeyWithPassword(crypto.randomBytes(32), password)).toThrow(
      'Unexpected GCM tag length.'
    );
  });

  it('rejects a wrapped payload that is too short', () => {
    expect(() => unwrapMasterKeyWithPassword(Buffer.alloc(10), password)).toThrow(
      'Invalid wrapped key length.'
    );
  });

  it('rejects a wrapped payload with the wrong magic', () => {
    const wrapped = Buffer.alloc(80, 1);
    expect(isPasswordWrappedPayload(wrapped)).toBe(false);
    expect(() => unwrapMasterKeyWithPassword(wrapped, password)).toThrow(
      'Invalid wrapped key magic.'
    );
  });

  it('rejects a wrapped payload whose ciphertext is shorter than a tag', () => {
    const wrapped = Buffer.alloc(80, 1);
    KEY_WRAP_MAGIC.copy(wrapped);
    const subarray = Buffer.prototype.subarray;
    const ciphertextStart = KEY_WRAP_MAGIC.length + 16 + 12;
    const spy = jest
      .spyOn(Buffer.prototype, 'subarray')
      .mockImplementation((...args: readonly unknown[]): Buffer => {
        const start = args[0];
        const end = args[1];
        if (start === ciphertextStart && end === undefined) {
          return Buffer.alloc(0);
        }
        const startNumber = typeof start === 'number' ? start : undefined;
        const endNumber = typeof end === 'number' ? end : undefined;
        return subarray.call(wrapped, startNumber, endNumber);
      });
    let thrown: unknown;
    try {
      unwrapMasterKeyWithPassword(wrapped, password);
    } catch (error) {
      thrown = error;
    } finally {
      spy.mockRestore();
    }
    expect(thrown).toBeInstanceOf(Error);
    if (!(thrown instanceof Error)) {
      throw new Error('expected an Error');
    }
    expect(thrown.message).toBe('Invalid wrapped ciphertext.');
  });

  it('rejects a decrypted key that is not 32 bytes', () => {
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const derived = deriveKeyFromPassword(password, salt);
    const cipher = crypto.createCipheriv('aes-256-gcm', derived, iv);
    const plain = crypto.randomBytes(33);
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const wrapped = Buffer.concat([KEY_WRAP_MAGIC, salt, iv, encrypted, authTag]);
    expect(() => unwrapMasterKeyWithPassword(wrapped, password)).toThrow('APP_PASSWORD_INVALID');
  });
});
