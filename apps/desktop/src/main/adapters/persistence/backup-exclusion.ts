import { execSync } from 'node:child_process';
import fs from 'node:fs';

/**
 * Marks a directory (and its contents) as excluded from OS backup systems.
 *
 * - **macOS**: sets `com.apple.metadata:com_apple_backup_excludeItem` via `xattr`,
 *   excluding the folder from Time Machine and iCloud backup.
 * - **Windows**: no action. Electron's `userData` is in `%APPDATA%` which is outside
 *   the default OneDrive backup scope (Documents, Desktop, Pictures).
 * - **Linux**: no common backup exclusion API; no action.
 *
 * Fails silently: backup inclusion is not a security blocker, and the `xattr`
 * command may be unavailable in sandboxed or non-standard environments.
 */
export function excludeDirectoryFromBackup(directoryPath: string): void {
  if (process.platform !== 'darwin') {
    return;
  }
  if (!fs.existsSync(directoryPath)) {
    return;
  }
  try {
    execSync(
      `xattr -w com.apple.metadata:com_apple_backup_excludeItem com.apple.backupd "${directoryPath}"`,
      { stdio: 'ignore' }
    );
  } catch {
    /* ignore failures (sandbox, permissions, missing xattr) */
  }
}
