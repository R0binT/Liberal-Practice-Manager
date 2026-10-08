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
    hasMeaningfulUserDataBeforeSecurityInit: jest.fn(),
  },
}));

import { safeStorage } from 'electron';

import { persistence } from '../../../persistence';
import { logger } from '../../../utils/logger';
import { getAuthStatus, isSessionLockDisabled } from '../auth';
import { clearMasterKey, isUnlocked } from '../context';
import { bootstrapLegacyDatabaseSecurityIfNeeded } from '../legacy-database-security-bootstrap';

const META_ENCRYPTED = 'security:encrypted';
const META_MASTER_KEY = 'security:masterKey';

const isEncryptionAvailable = safeStorage.isEncryptionAvailable as jest.MockedFunction<
  () => boolean
>;
const encryptString = safeStorage.encryptString as jest.MockedFunction<
  (plainText: string) => Buffer
>;
const decryptString = safeStorage.decryptString as jest.MockedFunction<
  (encrypted: Buffer) => string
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
const hasMeaningfulUserData =
  persistence.hasMeaningfulUserDataBeforeSecurityInit as jest.MockedFunction<() => boolean>;

const meta = new Map<string, string>();

function installDoubles(): void {
  meta.clear();
  clearMasterKey();
  isEncryptionAvailable.mockReturnValue(true);
  encryptString.mockImplementation((value: string) => Buffer.from(value, 'utf8'));
  decryptString.mockImplementation((value: Buffer) => value.toString('utf8'));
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
  hasMeaningfulUserData.mockReturnValue(false);
  jest.spyOn(logger, 'info').mockImplementation(() => undefined);
  jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
  jest.spyOn(logger, 'error').mockImplementation(() => undefined);
}

describe('bootstrapLegacyDatabaseSecurityIfNeeded', () => {
  beforeEach(() => {
    installDoubles();
  });

  afterEach(() => {
    clearMasterKey();
  });

  it('returns when security is already initialized', async () => {
    meta.set(META_ENCRYPTED, 'true');
    meta.set(META_MASTER_KEY, 'stored');
    await bootstrapLegacyDatabaseSecurityIfNeeded();
    expect(hasMeaningfulUserData).not.toHaveBeenCalled();
    expect(getAuthStatus()).toBe('locked');
  });

  it('returns when the database has no user data', async () => {
    await bootstrapLegacyDatabaseSecurityIfNeeded();
    expect(meta.has(META_ENCRYPTED)).toBe(false);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('warns and returns when OS secure storage is unavailable', async () => {
    hasMeaningfulUserData.mockReturnValue(true);
    isEncryptionAvailable.mockReturnValue(false);
    await bootstrapLegacyDatabaseSecurityIfNeeded();
    expect(logger.warn).toHaveBeenCalled();
    expect(meta.has(META_ENCRYPTED)).toBe(false);
    expect(isUnlocked()).toBe(false);
  });

  it('encrypts existing data with session lock disabled', async () => {
    hasMeaningfulUserData.mockReturnValue(true);
    await bootstrapLegacyDatabaseSecurityIfNeeded();
    expect(logger.info).toHaveBeenCalled();
    expect(getAuthStatus()).toBe('unlocked');
    expect(isSessionLockDisabled()).toBe(true);
    expect(meta.get(META_ENCRYPTED)).toBe('true');
  });

  it('logs and rethrows when setup fails', async () => {
    hasMeaningfulUserData.mockReturnValue(true);
    const failure = new Error('migrate failed');
    migrateSensitiveDataToEncrypted.mockRejectedValue(failure);
    await expect(bootstrapLegacyDatabaseSecurityIfNeeded()).rejects.toBe(failure);
    expect(logger.error).toHaveBeenCalledWith('Failed legacy security bootstrap', failure);
    expect(meta.get(META_ENCRYPTED)).toBe('false');
    expect(isUnlocked()).toBe(false);
  });
});
