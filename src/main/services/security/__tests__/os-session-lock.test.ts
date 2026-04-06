import type { BrowserWindow } from 'electron';

import { IPC_CHANNELS } from '../../../config/constants';
import {
  markUserInitiatedUnlockGraceWindow,
  performOsTriggeredSessionLock,
} from '../os-session-lock';

jest.mock('../auth', () => ({
  lockSecurity: jest.fn(),
  isSessionLockDisabled: jest.fn(() => false),
}));

jest.mock('../context', () => ({
  isUnlocked: jest.fn(),
}));

const { lockSecurity, isSessionLockDisabled } = jest.requireMock('../auth') as {
  lockSecurity: jest.Mock;
  isSessionLockDisabled: jest.Mock;
};
const { isUnlocked } = jest.requireMock('../context') as { isUnlocked: jest.Mock };

describe('performOsTriggeredSessionLock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls lockSecurity but does not notify when already locked', () => {
    (isUnlocked as jest.Mock).mockReturnValue(false);
    const send = jest.fn();
    const getWindow = (): BrowserWindow =>
      ({
        isDestroyed: () => false,
        webContents: { send },
      }) as unknown as BrowserWindow;

    performOsTriggeredSessionLock(getWindow, 'suspend');

    expect(lockSecurity).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('locks and sends AUTH_SESSION_LOCKED when session was unlocked', () => {
    (isUnlocked as jest.Mock).mockReturnValue(true);
    const send = jest.fn();
    const getWindow = (): BrowserWindow =>
      ({
        isDestroyed: () => false,
        webContents: { send },
      }) as unknown as BrowserWindow;

    performOsTriggeredSessionLock(getWindow, 'lock-screen');

    expect(lockSecurity).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(IPC_CHANNELS.AUTH_SESSION_LOCKED);
  });

  it('does not send when window is null', () => {
    (isUnlocked as jest.Mock).mockReturnValue(true);
    const getWindow = (): BrowserWindow | null => null;

    performOsTriggeredSessionLock(getWindow, 'suspend');

    expect(lockSecurity).toHaveBeenCalledTimes(1);
  });

  it('skips lock when session lock is disabled (optional security mode)', () => {
    (isSessionLockDisabled as jest.Mock).mockReturnValue(true);
    (isUnlocked as jest.Mock).mockReturnValue(true);
    const send = jest.fn();
    const getWindow = (): BrowserWindow =>
      ({
        isDestroyed: () => false,
        webContents: { send },
      }) as unknown as BrowserWindow;

    performOsTriggeredSessionLock(getWindow, 'suspend');

    expect(lockSecurity).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    (isSessionLockDisabled as jest.Mock).mockReturnValue(false);
  });

  it('skips lock during grace after user unlock (Windows Hello spurious OS events)', () => {
    (isUnlocked as jest.Mock).mockReturnValue(true);
    const send = jest.fn();
    const getWindow = (): BrowserWindow =>
      ({
        isDestroyed: () => false,
        webContents: { send },
      }) as unknown as BrowserWindow;

    markUserInitiatedUnlockGraceWindow();
    performOsTriggeredSessionLock(getWindow, 'lock-screen');

    expect(lockSecurity).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
