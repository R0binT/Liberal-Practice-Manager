jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/security/auth', () => ({
  changeAppPassword: jest.fn(),
  getAuthStatus: jest.fn(() => ({ unlocked: true })),
  getUnlockKeyFormat: jest.fn(() => 'app-password'),
  isSessionLockDisabled: jest.fn(() => false),
  lockSecurity: jest.fn(),
  migrateLegacyToAppPassword: jest.fn(),
  setupSecurity: jest.fn(),
  setupSecurityWithoutSessionLock: jest.fn(),
  unlockSecurity: jest.fn(),
}));

jest.mock('../../../adapters/security/os-session-lock', () => ({
  markUserInitiatedUnlockGraceWindow: jest.fn(),
}));

jest.mock('../../../adapters/security/os-unlock', () => ({
  disableOsUnlock: jest.fn(),
  enableOsUnlock: jest.fn(),
  getOsUnlockUiState: jest.fn(() => ({ available: true })),
  unlockWithOsVerification: jest.fn(),
}));

jest.mock('../../../adapters/security/setup-with-os-unlock', () => ({
  setupWithOsUnlockAndUnlock: jest.fn(),
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../pdf', () => ({
  focusMainWindow: jest.fn(),
  focusMainWindowAfterSystemCredential: jest.fn(),
}));

import {
  changeAppPassword,
  getAuthStatus,
  getUnlockKeyFormat,
  isSessionLockDisabled,
  lockSecurity,
  migrateLegacyToAppPassword,
  setupSecurity,
  setupSecurityWithoutSessionLock,
  unlockSecurity,
} from '../../../adapters/security/auth';
import { markUserInitiatedUnlockGraceWindow } from '../../../adapters/security/os-session-lock';
import {
  disableOsUnlock,
  enableOsUnlock,
  getOsUnlockUiState,
  unlockWithOsVerification,
} from '../../../adapters/security/os-unlock';
import { setupWithOsUnlockAndUnlock } from '../../../adapters/security/setup-with-os-unlock';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerAuthHandlers } from '../auth';
import { focusMainWindow, focusMainWindowAfterSystemCredential } from '../pdf';

import { handlerFor, mockedFn, type IpcEvent, type IpcHandler } from './capture-handlers';

registerAuthHandlers();

const ensureInitialized = mockedFn(persistence.ensureInitialized);
const setupSecurityMock = mockedFn(setupSecurity);
const setupWithoutLock = mockedFn(setupSecurityWithoutSessionLock);
const setupWithOs = mockedFn(setupWithOsUnlockAndUnlock);
const unlockSecurityMock = mockedFn(unlockSecurity);
const enableOs = mockedFn(enableOsUnlock);
const disableOs = mockedFn(disableOsUnlock);
const unlockWithOs = mockedFn(unlockWithOsVerification);
const migratePassword = mockedFn(migrateLegacyToAppPassword);
const changePassword = mockedFn(changeAppPassword);

const eventWith = (options: {
  readonly destroyed?: boolean;
  readonly send?: () => void;
}): IpcEvent => ({
  sender: {
    isDestroyed: () => options.destroyed === true,
    send: () => {
      if (options.send) {
        options.send();
      }
    },
  },
});

const call = async (
  channel: string,
  event: IpcEvent,
  ...args: readonly unknown[]
): Promise<unknown> => handlerFor(channel)(event, ...args);

describe('auth IPC handlers', () => {
  const liveEvent = eventWith({});

  beforeEach(() => {
    ensureInitialized.mockResolvedValue(undefined);
    mockedFn(getAuthStatus).mockReturnValue({ unlocked: true });
    mockedFn(getUnlockKeyFormat).mockReturnValue('app-password');
    mockedFn(isSessionLockDisabled).mockReturnValue(false);
    mockedFn(getOsUnlockUiState).mockReturnValue({ available: true });
    setupSecurityMock.mockResolvedValue(undefined);
    setupWithoutLock.mockResolvedValue(undefined);
    setupWithOs.mockResolvedValue(undefined);
    unlockSecurityMock.mockImplementation(() => undefined);
    enableOs.mockResolvedValue(undefined);
    disableOs.mockResolvedValue(undefined);
    unlockWithOs.mockResolvedValue(undefined);
    migratePassword.mockImplementation(() => undefined);
    changePassword.mockImplementation(() => undefined);
  });

  it('reads status, key format, session-lock flag, and OS unlock state', async () => {
    await expect(call(IPC_CHANNELS.AUTH_GET_STATUS, liveEvent)).resolves.toEqual({
      unlocked: true,
    });
    await expect(call(IPC_CHANNELS.AUTH_GET_UNLOCK_KEY_FORMAT, liveEvent)).resolves.toBe(
      'app-password'
    );
    await expect(call(IPC_CHANNELS.AUTH_IS_SESSION_LOCK_DISABLED, liveEvent)).resolves.toBe(false);
    await expect(call(IPC_CHANNELS.AUTH_GET_OS_UNLOCK_STATE, liveEvent)).resolves.toEqual({
      available: true,
    });
    expect(mockedFn(getAuthStatus)).toHaveBeenCalled();
    expect(mockedFn(getUnlockKeyFormat)).toHaveBeenCalled();
    expect(mockedFn(isSessionLockDisabled)).toHaveBeenCalled();
    expect(mockedFn(getOsUnlockUiState)).toHaveBeenCalled();
  });

  it('rejects an empty or non-string app password on setup', async () => {
    await expect(call(IPC_CHANNELS.AUTH_SETUP, liveEvent, '')).rejects.toThrow(
      'Invalid app password.'
    );
    await expect(call(IPC_CHANNELS.AUTH_SETUP, liveEvent, 12)).rejects.toThrow(
      'Invalid app password.'
    );
  });

  it('sets up security and pushes status, including send failures', async () => {
    await call(IPC_CHANNELS.AUTH_SETUP, liveEvent, 'secret');
    expect(setupSecurityMock).toHaveBeenCalledWith('secret');
    expect(mockedFn(markUserInitiatedUnlockGraceWindow)).toHaveBeenCalled();
    await call(IPC_CHANNELS.AUTH_SETUP, eventWith({ destroyed: true }), 'secret');
    await call(
      IPC_CHANNELS.AUTH_SETUP,
      eventWith({
        send: () => {
          throw new Error('send failed');
        },
      }),
      'secret'
    );
    await call(
      IPC_CHANNELS.AUTH_SETUP,
      eventWith({
        send: () => {
          throw 'send failed';
        },
      }),
      'secret'
    );
  });

  it('rethrows setup failures', async () => {
    setupSecurityMock.mockRejectedValue(new Error('setup failed'));
    await expect(call(IPC_CHANNELS.AUTH_SETUP, liveEvent, 'secret')).rejects.toThrow(
      'setup failed'
    );
  });

  it('sets up without a session lock', async () => {
    await call(IPC_CHANNELS.AUTH_SETUP_WITHOUT_SESSION_LOCK, liveEvent);
    expect(setupWithoutLock).toHaveBeenCalled();
  });

  it('rethrows setup without session lock failures', async () => {
    setupWithoutLock.mockRejectedValue(new Error('no lock'));
    await expect(call(IPC_CHANNELS.AUTH_SETUP_WITHOUT_SESSION_LOCK, liveEvent)).rejects.toThrow(
      'no lock'
    );
  });

  it('sets up with OS unlock using a custom reason and the default reason', async () => {
    await call(IPC_CHANNELS.AUTH_SETUP_WITH_OS_UNLOCK, liveEvent, 'Hello');
    expect(setupWithOs).toHaveBeenCalledWith('Hello');
    expect(mockedFn(focusMainWindowAfterSystemCredential)).toHaveBeenCalled();
    await call(IPC_CHANNELS.AUTH_SETUP_WITH_OS_UNLOCK, liveEvent, '');
    expect(setupWithOs).toHaveBeenCalledWith('Unlock Liberal Practice Manager');
  });

  it('rethrows OS setup failures', async () => {
    setupWithOs.mockRejectedValue(new Error('os setup'));
    await expect(call(IPC_CHANNELS.AUTH_SETUP_WITH_OS_UNLOCK, liveEvent, 'Hello')).rejects.toThrow(
      'os setup'
    );
  });

  it('unlocks with a password or with no password', async () => {
    await call(IPC_CHANNELS.AUTH_UNLOCK, liveEvent, 'secret');
    expect(unlockSecurityMock).toHaveBeenCalledWith('secret');
    expect(mockedFn(focusMainWindow)).toHaveBeenCalled();
    await call(IPC_CHANNELS.AUTH_UNLOCK, liveEvent, '');
    expect(unlockSecurityMock).toHaveBeenCalledWith(undefined);
  });

  it('rethrows unlock failures', async () => {
    unlockSecurityMock.mockImplementation(() => {
      throw new Error('bad password');
    });
    await expect(call(IPC_CHANNELS.AUTH_UNLOCK, liveEvent, 'secret')).rejects.toThrow(
      'bad password'
    );
  });

  it('locks the session and notifies the renderer', async () => {
    await call(IPC_CHANNELS.AUTH_LOCK, liveEvent);
    expect(mockedFn(lockSecurity)).toHaveBeenCalled();
  });

  it('rejects an invalid password when migrating or changing it', async () => {
    await expect(call(IPC_CHANNELS.AUTH_MIGRATE_APP_PASSWORD, liveEvent, '')).rejects.toThrow(
      'Invalid app password.'
    );
    await expect(call(IPC_CHANNELS.AUTH_CHANGE_APP_PASSWORD, liveEvent, 1)).rejects.toThrow(
      'Invalid new password.'
    );
  });

  it('migrates and changes the app password', async () => {
    await call(IPC_CHANNELS.AUTH_MIGRATE_APP_PASSWORD, liveEvent, 'next');
    await call(IPC_CHANNELS.AUTH_CHANGE_APP_PASSWORD, liveEvent, 'newer');
    expect(migratePassword).toHaveBeenCalledWith('next');
    expect(changePassword).toHaveBeenCalledWith('newer');
  });

  it('rethrows migrate and change failures', async () => {
    migratePassword.mockImplementation(() => {
      throw new Error('migrate failed');
    });
    changePassword.mockImplementation(() => {
      throw new Error('change failed');
    });
    await expect(call(IPC_CHANNELS.AUTH_MIGRATE_APP_PASSWORD, liveEvent, 'next')).rejects.toThrow(
      'migrate failed'
    );
    await expect(call(IPC_CHANNELS.AUTH_CHANGE_APP_PASSWORD, liveEvent, 'newer')).rejects.toThrow(
      'change failed'
    );
  });

  it('enables and disables OS unlock', async () => {
    await call(IPC_CHANNELS.AUTH_ENABLE_OS_UNLOCK, liveEvent);
    await call(IPC_CHANNELS.AUTH_DISABLE_OS_UNLOCK, liveEvent);
    expect(enableOs).toHaveBeenCalled();
    expect(disableOs).toHaveBeenCalled();
    expect(mockedFn(focusMainWindowAfterSystemCredential)).toHaveBeenCalled();
  });

  it('rethrows OS unlock enable and disable failures', async () => {
    enableOs.mockRejectedValue(new Error('enable failed'));
    disableOs.mockRejectedValue(new Error('disable failed'));
    await expect(call(IPC_CHANNELS.AUTH_ENABLE_OS_UNLOCK, liveEvent)).rejects.toThrow(
      'enable failed'
    );
    await expect(call(IPC_CHANNELS.AUTH_DISABLE_OS_UNLOCK, liveEvent)).rejects.toThrow(
      'disable failed'
    );
  });

  it('unlocks with OS verification', async () => {
    await call(IPC_CHANNELS.AUTH_UNLOCK_WITH_OS, liveEvent, 'Please');
    expect(unlockWithOs).toHaveBeenCalledWith('Please');
    await call(IPC_CHANNELS.AUTH_UNLOCK_WITH_OS, liveEvent, 5);
    expect(unlockWithOs).toHaveBeenCalledWith('Unlock Liberal Practice Manager');
  });

  it('rethrows OS unlock failures', async () => {
    unlockWithOs.mockRejectedValue(new Error('os unlock'));
    await expect(call(IPC_CHANNELS.AUTH_UNLOCK_WITH_OS, liveEvent, 'Please')).rejects.toThrow(
      'os unlock'
    );
  });
});
