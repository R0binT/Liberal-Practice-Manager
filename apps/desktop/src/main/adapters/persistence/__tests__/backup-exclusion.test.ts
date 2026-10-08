import { execSync } from 'node:child_process';
import fs from 'node:fs';

import { excludeDirectoryFromBackup } from '../backup-exclusion';

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
}));

jest.mock('node:child_process', () => ({
  execSync: jest.fn(),
}));

const existsSync = fs.existsSync as jest.MockedFunction<typeof fs.existsSync>;
const execSyncMock = execSync as jest.MockedFunction<typeof execSync>;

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

describe('excludeDirectoryFromBackup', () => {
  const directoryPath = '/tmp/practice-data';

  afterEach(() => {
    restorePlatform();
  });

  it('does nothing off macOS', () => {
    setPlatform('win32');
    excludeDirectoryFromBackup(directoryPath);
    setPlatform('linux');
    excludeDirectoryFromBackup(directoryPath);
    expect(existsSync).not.toHaveBeenCalled();
    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('does nothing when the directory is missing', () => {
    setPlatform('darwin');
    existsSync.mockReturnValue(false);
    excludeDirectoryFromBackup(directoryPath);
    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('sets the Time Machine exclusion attribute', () => {
    setPlatform('darwin');
    existsSync.mockReturnValue(true);
    excludeDirectoryFromBackup(directoryPath);
    expect(execSyncMock).toHaveBeenCalledWith(
      `xattr -w com.apple.metadata:com_apple_backup_excludeItem com.apple.backupd "${directoryPath}"`,
      { stdio: 'ignore' }
    );
  });

  it('ignores xattr failures', () => {
    setPlatform('darwin');
    existsSync.mockReturnValue(true);
    execSyncMock.mockImplementation(() => {
      throw new Error('xattr missing');
    });
    expect(() => excludeDirectoryFromBackup(directoryPath)).not.toThrow();
  });
});
