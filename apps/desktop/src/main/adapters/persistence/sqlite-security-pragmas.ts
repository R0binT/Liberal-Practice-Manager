import fs from 'node:fs';

import type Database from 'better-sqlite3-multiple-ciphers';

/**
 * Defense-in-depth for the practice SQLite database. Sensitive columns are still
 * encrypted with AES-256-GCM when app security is initialized; these pragmas tighten
 * the engine itself (integrity, locking, and reduced plaintext leakage on delete).
 */
export function applySqliteSecurityPragmas(db: Database.Database): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 10000');
  db.pragma('synchronous = FULL');
  db.pragma('secure_delete = ON');
  try {
    db.pragma('trusted_schema = OFF');
  } catch {
    /* Some SQLite builds omit or reject this pragma; ignore. */
  }
}

/**
 * Restricts database file permissions to owner-only on POSIX (main file, WAL, SHM).
 * No-op on Windows (relies on user profile isolation).
 */
export function restrictSqliteDbFilePermissions(dbPath: string): void {
  if (process.platform === 'win32') {
    return;
  }
  const suffixes = ['', '-wal', '-shm'] as const;
  for (const suffix of suffixes) {
    const filePath = dbPath + suffix;
    if (fs.existsSync(filePath)) {
      try {
        fs.chmodSync(filePath, 0o600);
      } catch {
        /* ignore chmod failures (e.g. read-only media) */
      }
    }
  }
}
