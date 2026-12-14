import {
  decryptLpmBackupUtf8,
  encryptLpmBackupUtf8,
  isLpmBackupPayload,
  LpmBackupPasswordError,
} from '../lib/lpm-encrypted-backup';

describe('lpm-encrypted-backup', () => {
  const sampleJson = '{"patients":[]}';
  const password = 'backup-test-password';

  test('round-trips snapshot JSON', () => {
    const encrypted = encryptLpmBackupUtf8(sampleJson, password);
    expect(isLpmBackupPayload(encrypted)).toBe(true);
    expect(decryptLpmBackupUtf8(encrypted, password)).toBe(sampleJson);
  });

  test('rejects wrong password', () => {
    const encrypted = encryptLpmBackupUtf8(sampleJson, password);
    expect(() => decryptLpmBackupUtf8(encrypted, 'wrong-password')).toThrow(LpmBackupPasswordError);
  });

  test('rejects empty password', () => {
    expect(() => encryptLpmBackupUtf8(sampleJson, '   ')).toThrow('LPM_BACKUP_PASSWORD_REQUIRED');
  });

  test('rejects non-backup buffers', () => {
    expect(isLpmBackupPayload(Buffer.from('not-a-backup'))).toBe(false);
    expect(() => decryptLpmBackupUtf8(Buffer.from('{}'), password)).toThrow(
      'LPM_BACKUP_INVALID_FORMAT'
    );
  });
});