export type AuthStatus = 'uninitialized' | 'locked' | 'unlocked';

export type UnlockKeyFormat = 'none' | 'legacy' | 'password';

export const getAuthStatus = async (): Promise<AuthStatus> => window.electronAPI.auth.getStatus();

export const getUnlockKeyFormat = async (): Promise<UnlockKeyFormat> =>
  window.electronAPI.auth.getUnlockKeyFormat();

export const setupAuth = async (appPassword: string): Promise<void> =>
  window.electronAPI.auth.setup(appPassword);

export const setupAuthWithoutSessionLock = async (): Promise<void> =>
  window.electronAPI.auth.setupWithoutSessionLock();

export const setupAuthWithOsUnlock = async (reason: string): Promise<void> =>
  window.electronAPI.auth.setupWithOsUnlock(reason);

export const isSessionLockDisabled = async (): Promise<boolean> =>
  window.electronAPI.auth.isSessionLockDisabled();

export const unlockAuth = async (appPassword?: string): Promise<void> =>
  window.electronAPI.auth.unlock(appPassword);

export const lockAuth = async (): Promise<void> => window.electronAPI.auth.lock();

export const migrateToAppPassword = async (appPassword: string): Promise<void> =>
  window.electronAPI.auth.migrateToAppPassword(appPassword);

export const changeAppPassword = async (newPassword: string): Promise<void> =>
  window.electronAPI.auth.changeAppPassword(newPassword);

export const getOsUnlockState = async (): Promise<{ supported: boolean; enabled: boolean }> =>
  window.electronAPI.auth.getOsUnlockState();

export const enableOsUnlock = async (): Promise<void> => window.electronAPI.auth.enableOsUnlock();

export const disableOsUnlock = async (): Promise<void> => window.electronAPI.auth.disableOsUnlock();

export const unlockAuthWithOs = async (reason: string): Promise<void> =>
  window.electronAPI.auth.unlockWithOs(reason);

export const subscribeAuthStatusChanged = (callback: (status: AuthStatus) => void): (() => void) =>
  window.electronAPI.onAuthStatusChanged(callback);

export const subscribeSessionLocked = (callback: () => void): (() => void) =>
  window.electronAPI.onSessionLocked(callback);
