import fs from 'node:fs';

import type Database from 'better-sqlite3-multiple-ciphers';

import {
  applySqliteSecurityPragmas,
  restrictSqliteDbFilePermissions,
} from '../sqlite-security-pragmas';

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
  chmodSync: jest.fn(),
}));

const existsSync = fs.existsSync as jest.MockedFunction<typeof fs.existsSync>;
const chmodSync = fs.chmodSync as jest.MockedFunction<typeof fs.chmodSync>;

const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');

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

describe('applySqliteSecurityPragmas', () => {
  it('applies the defense-in-depth pragmas, including trusted_schema', () => {
    const pragma = jest.fn();
    const db = { pragma } as unknown as Database.Database;
    applySqliteSecurityPragmas(db);
    expect(pragma.mock.calls.map(call => call[0])).toEqual([
      'journal_mode = WAL',
      'foreign_keys = ON',
      'busy_timeout = 10000',
      'synchronous = FULL',
      'secure_delete = ON',
      'trusted_schema = OFF',
    ]);
  });

  it('ignores builds that reject trusted_schema', () => {
    const pragma = jest.fn((statement: string) => {
      if (statement === 'trusted_schema = OFF') {
        throw new Error('unsupported');
      }
    });
    const db = { pragma } as unknown as Database.Database;
    expect(() => applySqliteSecurityPragmas(db)).not.toThrow();
    expect(pragma).toHaveBeenCalledWith('trusted_schema = OFF');
  });
});

describe('restrictSqliteDbFilePermissions', () => {
  const dbPath = 'C:\\temp\\practice.db';

  afterEach(() => {
    restorePlatform();
  });

  it('does nothing on Windows', () => {
    setPlatform('win32');
    restrictSqliteDbFilePermissions(dbPath);
    expect(existsSync).not.toHaveBeenCalled();
    expect(chmodSync).not.toHaveBeenCalled();
  });

  it('chmods existing files and ignores missing files and chmod failures', () => {
    setPlatform('linux');
    existsSync.mockImplementation((filePath: fs.PathLike) => String(filePath) !== `${dbPath}-shm`);
    chmodSync.mockImplementation((filePath: fs.PathLike) => {
      if (String(filePath).endsWith('-wal')) {
        throw new Error('read-only');
      }
    });
    expect(() => restrictSqliteDbFilePermissions(dbPath)).not.toThrow();
    expect(chmodSync).toHaveBeenCalledWith(dbPath, 0o600);
    expect(chmodSync).toHaveBeenCalledWith(`${dbPath}-wal`, 0o600);
    expect(chmodSync).not.toHaveBeenCalledWith(`${dbPath}-shm`, 0o600);
  });
});
