import { Buffer } from 'node:buffer';

/** Thrown by {@link assertUnlockedMasterKey}; stable text for IPC/renderer handling. */
export const APPLICATION_LOCKED_USER_MESSAGE =
  'Application is locked. Please unlock before continuing.';

let masterKey: Buffer | null = null;

export function setMasterKey(nextMasterKey: Buffer): void {
  masterKey = Buffer.from(nextMasterKey);
}

export function getMasterKey(): Buffer | null {
  return masterKey ? Buffer.from(masterKey) : null;
}

export function clearMasterKey(): void {
  masterKey = null;
}

export function isUnlocked(): boolean {
  return masterKey !== null;
}

export function assertUnlockedMasterKey(): void {
  if (!isUnlocked()) {
    throw new Error(APPLICATION_LOCKED_USER_MESSAGE);
  }
}

export function isApplicationLockedError(error: unknown): boolean {
  return error instanceof Error && error.message === APPLICATION_LOCKED_USER_MESSAGE;
}
