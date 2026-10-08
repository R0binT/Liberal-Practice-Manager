import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  APP_USER_DATA_DIR_NAME,
  getAllAppUserDataPathCandidates,
  getCanonicalUserDataPath,
  getDbPathForScripts,
  getUserDataParentDirForPlatform,
  migrateLegacyUserDataDirIfNeeded,
} from '../user-data-locations';

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
  mkdirSync: jest.fn(),
  copyFileSync: jest.fn(),
}));

const existsSync = fs.existsSync as jest.MockedFunction<typeof fs.existsSync>;
const mkdirSync = fs.mkdirSync as jest.MockedFunction<typeof fs.mkdirSync>;
const copyFileSync = fs.copyFileSync as jest.MockedFunction<typeof fs.copyFileSync>;

const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
const originalUserData = process.env.PRACTICE_MANAGER_USER_DATA;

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

describe('user-data-locations', () => {
  afterEach(() => {
    restorePlatform();
    if (originalUserData === undefined) {
      delete process.env.PRACTICE_MANAGER_USER_DATA;
    } else {
      process.env.PRACTICE_MANAGER_USER_DATA = originalUserData;
    }
  });

  it('resolves the parent directory for each platform', () => {
    const home = os.homedir();
    setPlatform('win32');
    expect(getUserDataParentDirForPlatform()).toBe(path.join(home, 'AppData', 'Roaming'));
    setPlatform('darwin');
    expect(getUserDataParentDirForPlatform()).toBe(
      path.join(home, 'Library', 'Application Support')
    );
    setPlatform('linux');
    expect(getUserDataParentDirForPlatform()).toBe(path.join(home, '.config'));
  });

  it('uses the env override when it is non-blank and the canonical folder otherwise', () => {
    delete process.env.PRACTICE_MANAGER_USER_DATA;
    setPlatform('win32');
    const canonical = path.join(os.homedir(), 'AppData', 'Roaming', APP_USER_DATA_DIR_NAME);
    expect(getCanonicalUserDataPath()).toBe(canonical);
    process.env.PRACTICE_MANAGER_USER_DATA = '   ';
    expect(getCanonicalUserDataPath()).toBe(canonical);
    process.env.PRACTICE_MANAGER_USER_DATA = '  custom-data  ';
    expect(getCanonicalUserDataPath()).toBe(path.resolve('custom-data'));
  });

  it('lists canonical and legacy folders and the script database path', () => {
    delete process.env.PRACTICE_MANAGER_USER_DATA;
    setPlatform('linux');
    const parent = path.join(os.homedir(), '.config');
    const candidates = getAllAppUserDataPathCandidates();
    expect(candidates).toEqual([
      path.join(parent, APP_USER_DATA_DIR_NAME),
      path.join(parent, 'practice-manager'),
      path.join(parent, 'Liberal Practice Manager'),
      path.join(parent, 'liberal-practice-manager'),
    ]);
    expect(getDbPathForScripts()).toBe(path.join(parent, APP_USER_DATA_DIR_NAME, 'facturation.db'));
  });

  it('skips migration when an override is set or the canonical database already exists', () => {
    const log = jest.fn();
    process.env.PRACTICE_MANAGER_USER_DATA = 'C:\\override';
    migrateLegacyUserDataDirIfNeeded(log);
    expect(existsSync).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();

    delete process.env.PRACTICE_MANAGER_USER_DATA;
    setPlatform('win32');
    const targetDb = path.join(getCanonicalUserDataPath(), 'facturation.db');
    existsSync.mockImplementation(filePath => String(filePath) === targetDb);
    migrateLegacyUserDataDirIfNeeded(log);
    expect(copyFileSync).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('copies the first legacy database into the canonical folder', () => {
    delete process.env.PRACTICE_MANAGER_USER_DATA;
    setPlatform('darwin');
    const targetRoot = getCanonicalUserDataPath();
    const targetDb = path.join(targetRoot, 'facturation.db');
    const legacyRoots = getAllAppUserDataPathCandidates().filter(
      candidate => candidate !== targetRoot
    );
    const sourceRoot = legacyRoots[1];
    if (!sourceRoot) {
      throw new Error('expected a legacy user data folder');
    }
    const sourceDb = path.join(sourceRoot, 'facturation.db');
    existsSync.mockImplementation(filePath => String(filePath) === sourceDb);
    const log = jest.fn();
    migrateLegacyUserDataDirIfNeeded(log);
    expect(mkdirSync).toHaveBeenCalledWith(targetRoot, { recursive: true });
    expect(copyFileSync).toHaveBeenCalledWith(sourceDb, targetDb);
    expect(log).toHaveBeenCalledWith('Migrated facturation.db to canonical app userData folder', {
      from: sourceRoot,
      to: targetRoot,
    });
    expect(copyFileSync).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no legacy database exists', () => {
    delete process.env.PRACTICE_MANAGER_USER_DATA;
    setPlatform('linux');
    existsSync.mockReturnValue(false);
    const log = jest.fn();
    migrateLegacyUserDataDirIfNeeded(log);
    expect(copyFileSync).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});
