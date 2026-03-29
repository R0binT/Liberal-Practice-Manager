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
});
