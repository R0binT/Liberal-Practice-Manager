import crypto from 'node:crypto';

import { createMasterKey } from '../crypto';
import {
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
});
