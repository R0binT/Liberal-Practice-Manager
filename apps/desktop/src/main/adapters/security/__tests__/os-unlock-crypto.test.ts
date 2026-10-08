import crypto from 'node:crypto';

import { openMasterKeyFromOsUnlock, sealMasterKeyForOsUnlock } from '../os-unlock-crypto';

describe('os-unlock-crypto', () => {
  it('round-trips the master key', () => {
    const masterKey = crypto.randomBytes(32);
    const dek = crypto.randomBytes(32);
    const blob = sealMasterKeyForOsUnlock(masterKey, dek);
    const out = openMasterKeyFromOsUnlock(blob, dek);
    expect(out.equals(masterKey)).toBe(true);
  });

  it('fails with wrong DEK', () => {
    const masterKey = crypto.randomBytes(32);
    const dek = crypto.randomBytes(32);
    const wrongDek = crypto.randomBytes(32);
    const blob = sealMasterKeyForOsUnlock(masterKey, dek);
    expect(() => openMasterKeyFromOsUnlock(blob, wrongDek)).toThrow();
  });

  it('rejects a master key that is not 32 bytes', () => {
    const dek = crypto.randomBytes(32);
    expect(() => sealMasterKeyForOsUnlock(crypto.randomBytes(16), dek)).toThrow(
      'Invalid master key length for OS unlock.'
    );
  });

  it('rejects an OS unlock key that is not 32 bytes', () => {
    expect(() => sealMasterKeyForOsUnlock(crypto.randomBytes(32), crypto.randomBytes(16))).toThrow(
      'Invalid OS unlock key length.'
    );
  });

  it('rejects a payload that is too short', () => {
    expect(() =>
      openMasterKeyFromOsUnlock(Buffer.alloc(8).toString('base64'), crypto.randomBytes(32))
    ).toThrow('Invalid OS unlock payload.');
  });

  it('rejects a decrypted master key that is not 32 bytes', () => {
    const dek = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
    const ciphertext = Buffer.concat([cipher.update(Buffer.from('x')), cipher.final()]);
    const tag = cipher.getAuthTag();
    const blob = Buffer.concat([iv, ciphertext, tag]).toString('base64');
    expect(() => openMasterKeyFromOsUnlock(blob, dek)).toThrow(
      'Decrypted master key has invalid length.'
    );
  });
});
