import type { BrowserWindow } from 'electron';

import { IPC_CHANNELS } from '../../../config/constants';
import {
  markUserInitiatedUnlockGraceWindow,
  performOsTriggeredSessionLock,
  registerOsTriggeredSessionLock,
} from '../os-session-lock';

const mockOsPowerHandlers: Record<string, Array<() => void>> = {};

jest.mock('electron', () => ({
  powerMonitor: {
    on: (event: string, handler: () => void): void => {
      const existing = mockOsPowerHandlers[event] ?? [];
      existing.push(handler);
      mockOsPowerHandlers[event] = existing;
    },
  },
}));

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

  it('does not send when the window is destroyed', () => {
    (isUnlocked as jest.Mock).mockReturnValue(true);
    const realNow = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(realNow + 60_000);
    const send = jest.fn();
    const getWindow = (): BrowserWindow =>
      ({
        isDestroyed: () => true,
        webContents: { send },
      }) as unknown as BrowserWindow;

    performOsTriggeredSessionLock(getWindow, 'suspend');

    expect(lockSecurity).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('registers each OS power event once and dispatches them', () => {
    const realNow = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(realNow + 60_000);
    (isUnlocked as jest.Mock).mockReturnValue(false);
    (isSessionLockDisabled as jest.Mock).mockReturnValue(false);
    const getWindow = (): BrowserWindow | null => null;

    registerOsTriggeredSessionLock(getWindow);
    registerOsTriggeredSessionLock(getWindow);

    const suspendHandlers = mockOsPowerHandlers.suspend ?? [];
    const lockScreenHandlers = mockOsPowerHandlers['lock-screen'] ?? [];
    expect(suspendHandlers).toHaveLength(1);
    expect(lockScreenHandlers).toHaveLength(1);
    suspendHandlers[0]?.();
    lockScreenHandlers[0]?.();
    expect(lockSecurity).toHaveBeenCalledTimes(2);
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
