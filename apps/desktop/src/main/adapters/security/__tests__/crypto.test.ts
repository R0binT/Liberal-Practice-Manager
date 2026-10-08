import { clearMasterKey, setMasterKey } from '../context';
import {
  createMasterKey,
  decryptOptionalText,
  decryptText,
  encryptDeterministicText,
  encryptOptionalDeterministicText,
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

  it('returns values that are already encrypted', () => {
    expect(encryptText('enc:v1:already')).toBe('enc:v1:already');
    expect(encryptDeterministicText('encd:v1:already')).toBe('encd:v1:already');
    expect(isEncryptedValue('plain-value')).toBe(false);
    expect(isEncryptedValue('encd:v1:token')).toBe(true);
  });

  it('throws when decrypting an encrypted value while locked', () => {
    setMasterKey(createMasterKey());
    const encrypted = encryptText('secret');
    clearMasterKey();
    expect(() => decryptText(encrypted)).toThrow('Master key is not loaded');
  });

  it('rejects encrypted payloads that are missing segments', () => {
    setMasterKey(createMasterKey());
    expect(() => decryptText('enc:v1:only-one')).toThrow('Invalid encrypted payload format');
    expect(() => decryptText('enc:v1:iv-part:cipher-part')).toThrow(
      'Invalid encrypted payload format'
    );
    expect(() => decryptText('enc:v1::cipher-part:tag-part')).toThrow(
      'Invalid encrypted payload format'
    );
  });

  it('encrypts and decrypts deterministic text', () => {
    setMasterKey(createMasterKey());
    const plaintext = 'patient-email@example.com';
    const first = encryptDeterministicText(plaintext);
    const second = encryptDeterministicText(plaintext);
    expect(first).toBe(second);
    expect(first.startsWith('encd:v1:')).toBe(true);
    expect(decryptText(first)).toBe(plaintext);
    expect(encryptDeterministicText(first)).toBe(first);
  });

  it('throws when deterministic encryption runs while locked', () => {
    expect(() => encryptDeterministicText('plain')).toThrow('Master key is not loaded');
  });

  it('encrypts optional values and decrypts them', () => {
    setMasterKey(createMasterKey());
    expect(encryptOptionalDeterministicText(undefined)).toBeNull();
    expect(encryptOptionalDeterministicText(null)).toBeNull();
    const deterministic = encryptOptionalDeterministicText('stable');
    expect(deterministic).not.toBeNull();
    expect(decryptOptionalText(deterministic ?? undefined)).toBe('stable');
    const optional = encryptOptionalText('hello');
    expect(decryptOptionalText(optional ?? undefined)).toBe('hello');
  });
});
