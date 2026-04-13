/**
 * Electron userData directory resolution.
 *
 * Default Electron `userData` uses `package.json` `name` / `productName`, which left scripts
 * (`wipe`, etc.) out of sync with the running app. We use a single canonical folder and
 * optional one-file migration from legacy locations.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { DB_FILENAME } from '@practice-manager/shared';

/** Canonical folder (stable; matches historical script paths and French product name). */
export const APP_USER_DATA_DIR_NAME = 'Gestionnaire Cabinet Liberal';

/** Folder names Electron may have created from older package.json / defaults. */
const LEGACY_USER_DATA_DIR_NAMES: readonly string[] = [
  'practice-manager',
  'Liberal Practice Manager',
  'liberal-practice-manager',
];

export function getUserDataParentDirForPlatform(): string {
  if (process.platform === 'win32') {
    return path.join(os.homedir(), 'AppData', 'Roaming');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support');
  }
  return path.join(os.homedir(), '.config');
}

/**
 * When set to an absolute (or resolvable) directory, the app and CLI scripts use it as
 * Electron `userData` instead of the default roaming folder. Used for automation and
 * `npm run screenshots` (see `scripts/run-screenshots.cjs`).
 */
export function getCanonicalUserDataPath(): string {
  const override = process.env.PRACTICE_MANAGER_USER_DATA?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(getUserDataParentDirForPlatform(), APP_USER_DATA_DIR_NAME);
}

/** All directories that may contain this app’s data (for wipe / factory reset). */
export function getAllAppUserDataPathCandidates(): string[] {
  const parent = getUserDataParentDirForPlatform();
  const names = new Set<string>([APP_USER_DATA_DIR_NAME, ...LEGACY_USER_DATA_DIR_NAMES]);
  return [...names].map(n => path.join(parent, n));
}

/**
 * Database path for CLI scripts (no Electron). Uses the canonical userData folder.
 */
export function getDbPathForScripts(): string {
  return path.join(getCanonicalUserDataPath(), DB_FILENAME);
}

export type UserDataMigrationLog = (message: string, context?: Record<string, unknown>) => void;

/**
 * If `facturation.db` exists only under a legacy userData folder, copy it into the canonical
 * folder so `app.setPath('userData', …)` does not strand existing users.
 */
export function migrateLegacyUserDataDirIfNeeded(log: UserDataMigrationLog): void {
  if (process.env.PRACTICE_MANAGER_USER_DATA?.trim()) {
    return;
  }
  const targetRoot = getCanonicalUserDataPath();
  const targetDb = path.join(targetRoot, DB_FILENAME);
  if (fs.existsSync(targetDb)) {
    return;
  }
  const others = getAllAppUserDataPathCandidates().filter(p => p !== targetRoot);
  for (const legacyRoot of others) {
    const legacyDb = path.join(legacyRoot, DB_FILENAME);
    if (!fs.existsSync(legacyDb)) {
      continue;
    }
    fs.mkdirSync(targetRoot, { recursive: true });
    fs.copyFileSync(legacyDb, targetDb);
    log('Migrated facturation.db to canonical app userData folder', {
      from: legacyRoot,
      to: targetRoot,
    });
    return;
  }
}
