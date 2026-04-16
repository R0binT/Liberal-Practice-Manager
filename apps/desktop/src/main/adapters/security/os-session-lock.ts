/**
 * Clears in-memory encryption keys when the OS suspends or locks the screen.
 */

import type { EventEmitter } from 'node:events';

import type { BrowserWindow } from 'electron';
import { powerMonitor } from 'electron';

import { IPC_CHANNELS } from '../../config/constants';
import { logger } from '../../utils/logger';

import { isSessionLockDisabled, lockSecurity } from './auth';
import { isUnlocked } from './context';

type WindowGetter = () => BrowserWindow | null;

const OS_LOCK_EVENTS = ['suspend', 'lock-screen'] as const;

let didRegisterOsLock = false;

/**
 * Windows Hello / Touch ID and related UIs can make the OS emit `lock-screen` or `suspend`
 * briefly. Without a grace period we would clear the master key immediately after a successful
 * unlock, so the renderer never stays unlocked (no visible error).
 */
let lastUserInitiatedUnlockMs = 0;

/** Call after password / OS unlock / setup so spurious OS lock events are ignored briefly. */
export const markUserInitiatedUnlockGraceWindow = (): void => {
  lastUserInitiatedUnlockMs = Date.now();
};

const OS_LOCK_GRACE_AFTER_USER_UNLOCK_MS = 12_000;

/**
 * Clears keys and notifies the renderer if the session was unlocked before this call.
 * Exposed for unit tests; powerMonitor wiring calls this.
 */
export const performOsTriggeredSessionLock = (getWindow: WindowGetter, reason: string): void => {
  if (isSessionLockDisabled()) {
    return;
  }
  if (Date.now() - lastUserInitiatedUnlockMs < OS_LOCK_GRACE_AFTER_USER_UNLOCK_MS) {
    logger.debug('Skipping OS-triggered session lock (grace after user unlock)', { reason });
    return;
  }
  const wasUnlocked = isUnlocked();
  lockSecurity();
  if (!wasUnlocked) {
    return;
  }
  logger.info('Session locked by OS event', { reason });
  const win = getWindow();
  if (!win || win.isDestroyed()) {
    return;
  }
  win.webContents.send(IPC_CHANNELS.AUTH_SESSION_LOCKED);
};

/**
 * Subscribe to OS power events and notify the renderer when an unlocked session was locked.
 * Safe to call once per app lifecycle (guards duplicate listeners if the window is recreated).
 * If the main window is recreated without process restart, the same getter should still
 * return the current `BrowserWindow` reference from `framework/main.ts`.
 */
export const registerOsTriggeredSessionLock = (getWindow: WindowGetter): void => {
  if (didRegisterOsLock) {
    return;
  }
  didRegisterOsLock = true;

  const emitter = powerMonitor as EventEmitter;
  for (const event of OS_LOCK_EVENTS) {
    emitter.on(event, () => performOsTriggeredSessionLock(getWindow, event));
  }
};
