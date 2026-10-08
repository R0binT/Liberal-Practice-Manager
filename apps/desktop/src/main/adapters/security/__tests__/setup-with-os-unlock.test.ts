jest.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: jest.fn(),
    encryptString: jest.fn(),
    decryptString: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    runRawUpdate: jest.fn(),
    migrateSensitiveDataToEncrypted: jest.fn(),
  },
}));

jest.mock('../os-unlock', () => ({
  enableOsUnlock: jest.fn(),
  unlockWithOsVerification: jest.fn(),
}));

import { safeStorage } from 'electron';

import { persistence } from '../../../persistence';
import { clearMasterKey, isUnlocked } from '../context';
import * as cryptoAdapter from '../crypto';
import { enableOsUnlock, unlockWithOsVerification } from '../os-unlock';
import { setupWithOsUnlockAndUnlock } from '../setup-with-os-unlock';

const META_ENCRYPTED = 'security:encrypted';
const META_MASTER_KEY = 'security:masterKey';
const REASON = 'Unlock the practice database';

const isEncryptionAvailable = safeStorage.isEncryptionAvailable as jest.MockedFunction<
  () => boolean
>;
const encryptString = safeStorage.encryptString as jest.MockedFunction<
  (plainText: string) => Buffer
>;
const getMetaValue = persistence.getMetaValue as jest.MockedFunction<
  (key: string) => string | undefined
>;
const setMetaValue = persistence.setMetaValue as jest.MockedFunction<
  (key: string, value: string) => void
>;
const runRawUpdate = persistence.runRawUpdate as jest.MockedFunction<
  (sql: string, params: unknown[]) => number
>;
const migrateSensitiveDataToEncrypted =
  persistence.migrateSensitiveDataToEncrypted as jest.MockedFunction<() => Promise<void>>;
const enableOsUnlockMock = enableOsUnlock as jest.MockedFunction<() => Promise<void>>;
const unlockWithOsVerificationMock = unlockWithOsVerification as jest.MockedFunction<
  (reason: string) => Promise<void>
>;

const meta = new Map<string, string>();

function installDoubles(): void {
  meta.clear();
  clearMasterKey();
  isEncryptionAvailable.mockReturnValue(true);
  encryptString.mockImplementation((value: string) => Buffer.from(value, 'utf8'));
  getMetaValue.mockImplementation((key: string) => meta.get(key));
  setMetaValue.mockImplementation((key: string, value: string) => {
    meta.set(key, value);
  });
  runRawUpdate.mockImplementation((_sql: string, params: unknown[]) => {
    const key = params[0];
    if (typeof key === 'string') {
      meta.delete(key);
    }
    return 1;
  });
  migrateSensitiveDataToEncrypted.mockResolvedValue(undefined);
  enableOsUnlockMock.mockResolvedValue(undefined);
  unlockWithOsVerificationMock.mockResolvedValue(undefined);
}

describe('setupWithOsUnlockAndUnlock', () => {
  beforeEach(() => {
    installDoubles();
  });

  afterEach(() => {
    clearMasterKey();
  });

  it('rejects when security is already initialized', async () => {
    meta.set(META_ENCRYPTED, 'true');
    meta.set(META_MASTER_KEY, 'stored-key');
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toThrow(
      'Security has already been initialized.'
    );
    expect(enableOsUnlockMock).not.toHaveBeenCalled();
  });

  it('sets up OS unlock and requests verification', async () => {
    await setupWithOsUnlockAndUnlock(REASON);
    expect(meta.get(META_ENCRYPTED)).toBe('true');
    expect(typeof meta.get(META_MASTER_KEY)).toBe('string');
    expect(migrateSensitiveDataToEncrypted).toHaveBeenCalledTimes(1);
    expect(enableOsUnlockMock).toHaveBeenCalledTimes(1);
    expect(unlockWithOsVerificationMock).toHaveBeenCalledWith(REASON);
    expect(meta.has('security:sessionLockDisabled')).toBe(false);
  });

  it('continues when encryption is marked but the master key is missing', async () => {
    meta.set(META_ENCRYPTED, 'true');
    await setupWithOsUnlockAndUnlock(REASON);
    expect(enableOsUnlockMock).toHaveBeenCalledTimes(1);
    expect(meta.get(META_ENCRYPTED)).toBe('true');
  });

  it('continues when a master key exists but encryption is not initialized', async () => {
    meta.set(META_MASTER_KEY, 'leftover');
    await setupWithOsUnlockAndUnlock(REASON);
    expect(meta.get(META_ENCRYPTED)).toBe('true');
    expect(enableOsUnlockMock).toHaveBeenCalledTimes(1);
  });

  it('rolls back when migration throws', async () => {
    const failure = new Error('migrate failed');
    migrateSensitiveDataToEncrypted.mockRejectedValue(failure);
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toBe(failure);
    expect(isUnlocked()).toBe(false);
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(meta.has(META_MASTER_KEY)).toBe(false);
    expect(runRawUpdate).toHaveBeenCalledWith('DELETE FROM meta WHERE key = ?', [META_MASTER_KEY]);
  });

  it('rolls back when enabling OS unlock throws', async () => {
    const failure = new Error('os unlock failed');
    enableOsUnlockMock.mockRejectedValue(failure);
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toBe(failure);
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(meta.has(META_MASTER_KEY)).toBe(false);
    expect(isUnlocked()).toBe(false);
  });

  it('rolls back when OS verification throws', async () => {
    const failure = new Error('verification failed');
    unlockWithOsVerificationMock.mockRejectedValue(failure);
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toBe(failure);
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(isUnlocked()).toBe(false);
  });

  it('rolls back when OS secure storage is unavailable', async () => {
    isEncryptionAvailable.mockReturnValue(false);
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toThrow(
      'OS secure storage is not available on this system.'
    );
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(isUnlocked()).toBe(false);
  });

  it('rolls back when the master key length is invalid', async () => {
    jest.spyOn(cryptoAdapter, 'createMasterKey').mockReturnValue(Buffer.alloc(4));
    await expect(setupWithOsUnlockAndUnlock(REASON)).rejects.toThrow('Invalid master key length.');
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(meta.has(META_MASTER_KEY)).toBe(false);
    expect(isUnlocked()).toBe(false);
  });
});
