import { PaymentStatus, SCHEMA_MIGRATIONS, SCHEMA_SQL } from '@practice-manager/shared';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Mobile uses a separate filename from desktop {@link DB_FILENAME} (`facturation.db`). */
export const MOBILE_DATABASE_FILENAME = 'practice-mobile.db';

/**
 * Alignment notes (ADR 0006 / 0014): mobile runs the same `SCHEMA_SQL` + `SCHEMA_MIGRATIONS` as desktop
 * so snapshot import stays compatible. Gaps until later waves:
 * - No SQLCipher / field encryption (ADR 0007); PHI is stored in plaintext SQLite in the app sandbox.
 * - `audit_log`, `sync_changes`, and `calendar_event_mappings` tables exist after bootstrap but are unused on mobile.
 * - Invoice/quote create/update persistence is not implemented ({@link MOBILE_SUPPORTS_INVOICE_QUOTE_WRITES}).
 */
export const MOBILE_SCHEMA_ALIGNMENT_NOTES = [
  'Uses @practice-manager/shared SCHEMA_SQL and SCHEMA_MIGRATIONS.',
  'Database file: practice-mobile.db (not facturation.db).',
  'Plaintext PHI in SQLite — no SQLCipher in this build.',
  'audit_log / sync_changes / calendar_event_mappings: schema only, no mobile writers yet.',
] as const;

export const MOBILE_SUPPORTS_INVOICE_QUOTE_WRITES = false;

const MOBILE_SQLITE_BOOT_PRAGMAS = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 10000;
  PRAGMA synchronous = FULL;
  PRAGMA secure_delete = ON;
`;

const CANCELLED_SESSION_PAYMENT_RESET_SQL = `UPDATE billing_sessions
 SET payment_status = ?, payment_method = NULL, paid_at = NULL
 WHERE cancelled = 1
   AND (
     COALESCE(payment_status, '') != ?
     OR payment_method IS NOT NULL
     OR paid_at IS NOT NULL
   )`;

export const applySharedSchemaToMobileDatabase = (db: SQLiteDatabase): void => {
  db.execSync(MOBILE_SQLITE_BOOT_PRAGMAS);
  db.execSync(SCHEMA_SQL);
  for (const migration of SCHEMA_MIGRATIONS) {
    try {
      db.execSync(migration);
    } catch {
      /* idempotent — column/table may already exist */
    }
  }
  db.runSync(CANCELLED_SESSION_PAYMENT_RESET_SQL, PaymentStatus.UNPAID, PaymentStatus.UNPAID);
  try {
    db.execSync('PRAGMA trusted_schema = OFF;');
  } catch {
    /* Some SQLite builds reject this pragma; ignore. */
  }
};