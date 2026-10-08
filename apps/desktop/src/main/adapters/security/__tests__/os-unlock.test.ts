import { systemPreferences } from 'electron';

import { persistence } from '../../../persistence';
import { requestWindowsUserVerification } from '../../../utils/windows-user-verification';
import {
  clearSessionLockDisabledPreference,
  getAuthStatus,
  getUnlockKeyFormat,
  restoreSessionLockDisabledForLegacyKeyOnly,
} from '../auth';
import { getMasterKey, isUnlocked, setMasterKey } from '../context';
import {
  disableOsUnlock,
  enableOsUnlock,
  getOsUnlockUiState,
  isOsUnlockConfigured,
  isOsUnlockSupportedByPlatform,
  unlockWithOsVerification,
} from '../os-unlock';

type KeytarMode = 'default' | 'named' | 'default-without-setter' | 'missing';

const mockKeytarState: { mode: KeytarMode } = { mode: 'default' };

const mockKeytarApi = {
  setPassword: jest.fn(async (_service: string, _account: string, _password: string) => undefined),
  getPassword: jest.fn(async (_service: string, _account: string): Promise<string | null> => null),
  deletePassword: jest.fn(async (_service: string, _account: string) => true),
};

jest.mock('keytar', () => {
  const api = {
    setPassword: (service: string, account: string, password: string): Promise<void> =>
      mockKeytarApi.setPassword(service, account, password),
    getPassword: (service: string, account: string): Promise<string | null> =>
      mockKeytarApi.getPassword(service, account),
    deletePassword: (service: string, account: string): Promise<boolean> =>
      mockKeytarApi.deletePassword(service, account),
  };
  return {
    __esModule: true,
    get setPassword(): typeof api.setPassword | undefined {
      return mockKeytarState.mode === 'missing' ? undefined : api.setPassword;
    },
    get getPassword(): typeof api.getPassword {
      return api.getPassword;
    },
    get deletePassword(): typeof api.deletePassword {
      return api.deletePassword;
    },
    get default():
      | typeof api
      | { getPassword: typeof api.getPassword; deletePassword: typeof api.deletePassword }
      | undefined {
      if (mockKeytarState.mode === 'default') {
        return api;
      }
      if (mockKeytarState.mode === 'default-without-setter') {
        return { getPassword: api.getPassword, deletePassword: api.deletePassword };
      }
      return undefined;
    },
  };
});

jest.mock('electron', () => ({
  systemPreferences: {
    canPromptTouchID: jest.fn(() => true),
    promptTouchID: jest.fn(async () => undefined),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    runRawUpdate: jest.fn(),
  },
}));

jest.mock('../../../utils/windows-user-verification', () => ({
  requestWindowsUserVerification: jest.fn(async () => undefined),
}));

jest.mock('../auth', () => ({
  clearSessionLockDisabledPreference: jest.fn(),
  getAuthStatus: jest.fn(),
  getUnlockKeyFormat: jest.fn(),
  restoreSessionLockDisabledForLegacyKeyOnly: jest.fn(),
}));

jest.mock('../context', () => ({
  getMasterKey: jest.fn(),
  isUnlocked: jest.fn(),
  setMasterKey: jest.fn(),
}));

const canPromptTouchID = systemPreferences.canPromptTouchID as jest.MockedFunction<
  typeof systemPreferences.canPromptTouchID
>;
const promptTouchID = systemPreferences.promptTouchID as jest.MockedFunction<
  typeof systemPreferences.promptTouchID
>;
const getMetaValue = persistence.getMetaValue as jest.MockedFunction<
  (key: string) => string | null
>;
const setMetaValue = persistence.setMetaValue as jest.MockedFunction<
  (key: string, value: string) => void
>;
const runRawUpdate = persistence.runRawUpdate as unknown as jest.MockedFunction<
  (sql: string, params: readonly string[]) => void
>;
const windowsVerification = requestWindowsUserVerification as jest.MockedFunction<
  typeof requestWindowsUserVerification
>;
const authStatus = getAuthStatus as jest.MockedFunction<typeof getAuthStatus>;
const unlockFormat = getUnlockKeyFormat as jest.MockedFunction<typeof getUnlockKeyFormat>;
const unlocked = isUnlocked as jest.MockedFunction<typeof isUnlocked>;
const masterKey = getMasterKey as jest.MockedFunction<typeof getMasterKey>;
const applyMasterKey = setMasterKey as jest.MockedFunction<typeof setMasterKey>;

const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
const KEYTAR_SERVICE = 'com.liberalpracticemanager.desktop';
const KEYTAR_ACCOUNT = 'os-unlock-dek-v1';

const setPlatform = (platform: NodeJS.Platform): void => {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    enumerable: true,
    value: platform,
  });
};

const restorePlatform = (): void => {
  if (platformDescriptor) {
    Object.defineProperty(process, 'platform', platformDescriptor);
  }
};

describe('os-unlock', () => {
  const storedMasterKey = Buffer.alloc(32, 9);

  beforeEach(() => {
    mockKeytarState.mode = 'default';
    mockKeytarApi.setPassword.mockImplementation(async () => undefined);
    mockKeytarApi.getPassword.mockImplementation(async () => null);
    mockKeytarApi.deletePassword.mockImplementation(async () => true);
    setPlatform('win32');
    canPromptTouchID.mockReturnValue(true);
    unlocked.mockReturnValue(true);
    masterKey.mockReturnValue(storedMasterKey);
    unlockFormat.mockReturnValue('password');
    authStatus.mockReturnValue('locked');
    getMetaValue.mockReturnValue(null);
  });

  afterEach(() => {
    restorePlatform();
  });

  describe('platform support and configuration', () => {
    it('supports Windows and a Mac that can prompt Touch ID', () => {
      setPlatform('win32');
      expect(isOsUnlockSupportedByPlatform()).toBe(true);
      setPlatform('darwin');
      canPromptTouchID.mockReturnValue(true);
      expect(isOsUnlockSupportedByPlatform()).toBe(true);
      canPromptTouchID.mockReturnValue(false);
      expect(isOsUnlockSupportedByPlatform()).toBe(false);
      setPlatform('linux');
      expect(isOsUnlockSupportedByPlatform()).toBe(false);
    });

    it('treats only a non-empty string blob as configured', () => {
      getMetaValue.mockReturnValue(null);
      expect(isOsUnlockConfigured()).toBe(false);
      getMetaValue.mockReturnValue('');
      expect(isOsUnlockConfigured()).toBe(false);
      getMetaValue.mockReturnValue(1 as unknown as string);
      expect(isOsUnlockConfigured()).toBe(false);
      getMetaValue.mockReturnValue('blob');
      expect(isOsUnlockConfigured()).toBe(true);
    });

    it('reports the UI state from support and configuration', () => {
      setPlatform('linux');
      getMetaValue.mockReturnValue(null);
      expect(getOsUnlockUiState()).toEqual({ supported: false, enabled: false });
      setPlatform('win32');
      getMetaValue.mockReturnValue('blob');
      expect(getOsUnlockUiState()).toEqual({ supported: true, enabled: true });
    });
  });

  describe('enableOsUnlock', () => {
    it('rejects when the app is locked, unsupported, already enabled, or unreadable', async () => {
      unlocked.mockReturnValue(false);
      await expect(enableOsUnlock()).rejects.toThrow(
        'Application must be unlocked to enable OS unlock.'
      );

      unlocked.mockReturnValue(true);
      setPlatform('linux');
      await expect(enableOsUnlock()).rejects.toThrow('OS_UNLOCK_NOT_AVAILABLE');

      setPlatform('darwin');
      canPromptTouchID.mockReturnValue(false);
      await expect(enableOsUnlock()).rejects.toThrow('OS_UNLOCK_NOT_AVAILABLE');

      setPlatform('win32');
      getMetaValue.mockReturnValue('already');
      await expect(enableOsUnlock()).rejects.toThrow('OS unlock is already enabled.');

      getMetaValue.mockReturnValue(null);
      masterKey.mockReturnValue(null);
      await expect(enableOsUnlock()).rejects.toThrow('Master key is not loaded.');

      masterKey.mockReturnValue(storedMasterKey);
      unlockFormat.mockReturnValue('none');
      await expect(enableOsUnlock()).rejects.toThrow(
        'Security storage is unreadable; fix unlock before enabling OS unlock.'
      );
    });

    it('stores the sealed key and clears the session-lock preference', async () => {
      await enableOsUnlock();
      expect(mockKeytarApi.setPassword).toHaveBeenCalledWith(
        KEYTAR_SERVICE,
        KEYTAR_ACCOUNT,
        expect.stringMatching(/^[A-Za-z0-9+/]+=*$/)
      );
      expect(setMetaValue).toHaveBeenCalledWith(
        'security:osUnlockBlob',
        expect.stringMatching(/\S/)
      );
      expect(clearSessionLockDisabledPreference).toHaveBeenCalledTimes(1);
    });

    it('rolls back keytar and meta when saving the blob fails', async () => {
      mockKeytarApi.setPassword.mockRejectedValueOnce(new Error('keychain full'));
      await expect(enableOsUnlock()).rejects.toThrow('keychain full');
      expect(mockKeytarApi.deletePassword).toHaveBeenCalledWith(KEYTAR_SERVICE, KEYTAR_ACCOUNT);
      expect(runRawUpdate).toHaveBeenCalledWith('DELETE FROM meta WHERE key = ?', [
        'security:osUnlockBlob',
      ]);

      mockKeytarApi.setPassword.mockRejectedValueOnce(new Error('keychain full'));
      mockKeytarApi.deletePassword.mockRejectedValueOnce(new Error('cleanup failed'));
      await expect(enableOsUnlock()).rejects.toThrow('keychain full');
      expect(runRawUpdate).toHaveBeenCalledTimes(2);
    });
  });

  describe('loadKeytar shapes via disableOsUnlock', () => {
    it('requires an unlocked app', async () => {
      unlocked.mockReturnValue(false);
      await expect(disableOsUnlock()).rejects.toThrow(
        'Application must be unlocked to disable OS unlock.'
      );
    });

    it('deletes the credential from the default, named, or setter-less export', async () => {
      mockKeytarState.mode = 'default';
      await disableOsUnlock();
      mockKeytarState.mode = 'named';
      await disableOsUnlock();
      mockKeytarState.mode = 'default-without-setter';
      await disableOsUnlock();
      expect(mockKeytarApi.deletePassword).toHaveBeenCalledTimes(3);
      expect(restoreSessionLockDisabledForLegacyKeyOnly).toHaveBeenCalledTimes(3);
      expect(runRawUpdate).toHaveBeenCalledWith('DELETE FROM meta WHERE key = ?', [
        'security:osUnlockBlob',
      ]);
    });

    it('ignores a delete failure and still clears the blob', async () => {
      mockKeytarApi.deletePassword.mockRejectedValueOnce(new Error('busy'));
      await expect(disableOsUnlock()).resolves.toBeUndefined();
      expect(runRawUpdate).toHaveBeenCalledTimes(1);
    });

    it('throws when keytar cannot be loaded', async () => {
      mockKeytarState.mode = 'missing';
      await expect(disableOsUnlock()).rejects.toThrow(
        'Failed to load keytar (native module unavailable or incompatible).'
      );
    });
  });

  describe('unlockWithOsVerification', () => {
    it('rejects uninitialized, missing, or unsupported unlock', async () => {
      authStatus.mockReturnValue('uninitialized');
      await expect(unlockWithOsVerification('unlock')).rejects.toThrow(
        'Security is not initialized yet.'
      );

      authStatus.mockReturnValue('locked');
      unlocked.mockReturnValue(true);
      await expect(unlockWithOsVerification('unlock')).resolves.toBeUndefined();
      expect(promptTouchID).not.toHaveBeenCalled();

      unlocked.mockReturnValue(false);
      getMetaValue.mockReturnValue(null);
      await expect(unlockWithOsVerification('unlock')).rejects.toThrow('OS_UNLOCK_NOT_ENABLED');

      getMetaValue.mockReturnValue('blob');
      setPlatform('linux');
      await expect(unlockWithOsVerification('unlock')).rejects.toThrow('OS_UNLOCK_NOT_AVAILABLE');
    });

    it('rejects when the blob disappears after the support check', async () => {
      unlocked.mockReturnValue(false);
      let reads = 0;
      getMetaValue.mockImplementation(() => {
        reads += 1;
        return reads === 1 ? 'blob' : null;
      });
      await expect(unlockWithOsVerification('unlock')).rejects.toThrow('OS_UNLOCK_NOT_ENABLED');
    });

    it('rejects a missing OS key after the user is verified', async () => {
      unlocked.mockReturnValue(false);
      getMetaValue.mockReturnValue('blob');
      mockKeytarApi.getPassword.mockResolvedValueOnce(null);
      await expect(unlockWithOsVerification('please')).rejects.toThrow('OS_UNLOCK_KEY_MISSING');
      expect(windowsVerification).toHaveBeenCalledWith('please');
    });

    it('prompts Touch ID on macOS and Windows Hello on Windows, then loads the master key', async () => {
      await enableOsUnlock();
      const savedDek = mockKeytarApi.setPassword.mock.calls[0]?.[2];
      const savedBlob = setMetaValue.mock.calls[0]?.[1];
      if (!savedDek || !savedBlob) {
        throw new Error('expected a sealed OS unlock key');
      }

      unlocked.mockReturnValue(false);
      authStatus.mockReturnValue('locked');
      getMetaValue.mockReturnValue(savedBlob);
      mockKeytarApi.getPassword.mockResolvedValue(savedDek);

      setPlatform('darwin');
      canPromptTouchID.mockReturnValue(true);
      await unlockWithOsVerification('touch');
      expect(promptTouchID).toHaveBeenCalledWith('touch');

      setPlatform('win32');
      await unlockWithOsVerification('hello');
      expect(windowsVerification).toHaveBeenCalledWith('hello');
      expect(applyMasterKey).toHaveBeenCalledTimes(2);
      const restored = applyMasterKey.mock.calls[0]?.[0];
      expect(Buffer.isBuffer(restored)).toBe(true);
      expect(restored?.equals(storedMasterKey)).toBe(true);
    });

    it('rejects when the platform disappears before the presence prompt', async () => {
      unlocked.mockReturnValue(false);
      setPlatform('darwin');
      canPromptTouchID.mockReturnValue(true);
      let reads = 0;
      getMetaValue.mockImplementation(() => {
        reads += 1;
        if (reads >= 2) {
          setPlatform('linux');
        }
        return 'blob';
      });
      await expect(unlockWithOsVerification('switch')).rejects.toThrow('OS_UNLOCK_NOT_AVAILABLE');
    });
  });
});
