import { clearMasterKey, setMasterKey } from '../context';
import {
  createMasterKey,
  decryptOptionalText,
  decryptText,
  encryptOptionalText,
  encryptText,
  isEncryptedValue,
} from '../crypto';

describe('security crypto', () => {
  beforeEach(() => {
    clearMasterKey();
  });

  afterEach(() => {
    clearMasterKey();
  });

  it('encrypts and decrypts text with loaded master key', () => {
    setMasterKey(createMasterKey());
    const plaintext = 'sensitive-value';
    const encrypted = encryptText(plaintext);

    expect(encrypted).not.toBe(plaintext);
    expect(isEncryptedValue(encrypted)).toBe(true);
    expect(decryptText(encrypted)).toBe(plaintext);
  });

  it('returns plaintext as-is when value is not encrypted', () => {
    setMasterKey(createMasterKey());
    const plaintext = 'already-plain';
    expect(decryptText(plaintext)).toBe(plaintext);
  });

  it('supports optional helpers with null and undefined', () => {
    setMasterKey(createMasterKey());
    expect(encryptOptionalText(undefined)).toBeNull();
    expect(encryptOptionalText(null)).toBeNull();
    expect(decryptOptionalText(undefined)).toBeUndefined();
    expect(decryptOptionalText(null)).toBeUndefined();
  });

  it('throws if trying to encrypt while locked', () => {
    expect(() => encryptText('x')).toThrow('Master key is not loaded');
  });
});
