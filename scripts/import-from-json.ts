/**
 * Standalone script to import data from a legacy export JSON file (e.g. facturation.json)
 * into the SQLite database. Can be run from CLI (no Electron).
 *
 * Usage:
 *   npm run import-from-json
 *   npm run import-from-json -- path/to/export.json
 *
 * Default JSON path: same directory as the DB (userData), facturation.json
 */

import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3-multiple-ciphers';

import type {
  Patient,
  BillingSession,
  Practitioner,
  Invoice,
  Quote,
} from '../apps/desktop/src/shared/types';
import {
  getDbPathForScripts,
  SCHEMA_MIGRATIONS,
  SCHEMA_SQL,
} from '../apps/desktop/src/main/adapters/persistence/schema';
import {
  applySqliteSecurityPragmas,
  restrictSqliteDbFilePermissions,
} from '../apps/desktop/src/main/adapters/persistence/sqlite-security-pragmas';

function isDatabaseEncrypted(dbPath: string): boolean {
  if (!fs.existsSync(dbPath)) {
    return false;
  }
  const fd = fs.openSync(dbPath, 'r');
  try {
    const header = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    if (bytesRead < 16) {
      return false;
    }
    return !header.toString('utf8', 0, 16).startsWith('SQLite format 3\0');
  } finally {
    fs.closeSync(fd);
  }
}

interface DatabaseData {
  patients?: Patient[];
  billingSessions?: BillingSession[];
  invoices?: Invoice[];
  quotes?: Quote[];
  practitioner?: Practitioner;
  nextPatientId?: number;
  nextSessionId?: number;
  nextInvoiceId?: number;
  nextQuoteId?: number;
  invoiceCountersByYear?: { [year: string]: number };
  quoteCountersByYear?: { [year: string]: number };
}

function patientToRow(p: Patient): Record<string, unknown> {
  return {
    first_name: p.firstName,
    last_name: p.lastName,
    date_of_birth: p.dateOfBirth ?? null,
    address: p.address ?? null,
    city: p.city ?? null,
    postal_code: p.postalCode ?? null,
    phone: p.phone ?? null,
    email: p.email ?? null,
    social_security_number: p.socialSecurityNumber ?? null,
    doctolib_id: p.doctolibId ?? null,
    notes: p.notes ?? null,
    created_at: p.createdAt ?? new Date().toISOString(),
    updated_at: p.updatedAt ?? new Date().toISOString(),
  };
}

function sessionToRow(s: BillingSession): Record<string, unknown> {
  return {
    patient_id: s.patientId,
    date: s.date,
    duration: s.duration,
    price: s.price,
    quantity: s.quantity ?? null,
    notes: s.notes ?? null,
    payment_status: s.paymentStatus ?? null,
    payment_method: s.paymentMethod ?? null,
    paid_at: s.paidAt ?? null,
    cancelled: s.cancelled ? 1 : 0,
    no_show: s.noShow ? 1 : 0,
    doctolib_appointment_id: s.doctolibAppointmentId?.trim() || null,
    import_keep: s.importKeep === true ? 1 : 0,
    created_at: s.createdAt ?? new Date().toISOString(),
  };
}

function normalizeData(data: unknown): DatabaseData {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid JSON: expected an object');
  }
  const raw = data as Record<string, unknown>;
  return {
    patients: (raw.patients ?? raw.Patients) as Patient[] | undefined,
    billingSessions: (raw.billingSessions ?? raw.billing_sessions ?? raw.BillingSessions) as
      | BillingSession[]
      | undefined,
    invoices: (raw.invoices ?? raw.Invoices) as Invoice[] | undefined,
    quotes: (raw.quotes ?? raw.Quotes) as Quote[] | undefined,
    practitioner: (raw.practitioner ?? raw.Practitioner) as Practitioner | undefined,
    nextPatientId: (raw.nextPatientId ?? raw.next_patient_id) as number | undefined,
    nextSessionId: (raw.nextSessionId ?? raw.next_session_id) as number | undefined,
    nextInvoiceId: (raw.nextInvoiceId ?? raw.next_invoice_id) as number | undefined,
    nextQuoteId: (raw.nextQuoteId ?? raw.next_quote_id) as number | undefined,
    invoiceCountersByYear: (raw.invoiceCountersByYear ?? raw.invoice_counters_by_year) as
      | { [year: string]: number }
      | undefined,
    quoteCountersByYear: (raw.quoteCountersByYear ?? raw.quote_counters_by_year) as
      | { [year: string]: number }
      | undefined,
  };
}

function importFromJson() {
  const dbPath = getDbPathForScripts();
  const dbDir = path.dirname(dbPath);

  if (isDatabaseEncrypted(dbPath)) {
    console.error('❌ Database is SQLCipher-encrypted. CLI scripts cannot access encrypted databases.');
    console.error('   Use `npm run wipe` to remove the database, or access data through the app.');
    process.exit(1);
  }

  const jsonPathArg = process.argv[2];
  const jsonPath = jsonPathArg
    ? path.resolve(process.cwd(), jsonPathArg)
    : path.join(dbDir, 'facturation.json');

  if (!fs.existsSync(jsonPath)) {
    console.error('JSON file not found:', jsonPath);
    console.error('');
    console.error('Usage: npm run import-from-json [path/to/facturation.json]');
    console.error('Default path: same directory as the database (facturation.json)');
    process.exit(1);
  }

  let data: DatabaseData;
  try {
    const content = fs.readFileSync(jsonPath, 'utf-8');
    const parsed = JSON.parse(content) as unknown;
    data = normalizeData(parsed);
  } catch (err) {
    console.error('Failed to read or parse JSON:', err);
    process.exit(1);
  }

  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new Database(dbPath);
  applySqliteSecurityPragmas(db);
  db.exec(SCHEMA_SQL);
  for (const migration of SCHEMA_MIGRATIONS) {
    try {
      db.exec(migration);
    } catch {
      // Column or table already exists on databases created before this script.
    }
  }

  try {
    db.exec('BEGIN');

    db.prepare('DELETE FROM patients').run();
    db.prepare('DELETE FROM billing_sessions').run();
    db.prepare('DELETE FROM invoices').run();
    db.prepare('DELETE FROM quotes').run();
    db.prepare('DELETE FROM practitioner').run();
    db.prepare('DELETE FROM meta').run();

    const patients = data.patients ?? [];
    const billingSessions = data.billingSessions ?? [];
    const invoices = data.invoices ?? [];
    const quotes = data.quotes ?? [];

    const insPatient = db.prepare(
      `INSERT INTO patients (id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of patients) {
      const r = patientToRow(p);
      insPatient.run(
        p.id,
        r.first_name,
        r.last_name,
        r.date_of_birth,
        r.address,
        r.city,
        r.postal_code,
        r.phone,
        r.email,
        r.social_security_number,
        r.doctolib_id,
        r.notes,
        r.created_at,
        r.updated_at
      );
    }

    const insSession = db.prepare(
      `INSERT INTO billing_sessions (id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of billingSessions) {
      const r = sessionToRow(s);
      insSession.run(
        s.id,
        r.patient_id,
        r.date,
        r.duration,
        r.price,
        r.quantity,
        r.notes,
        r.payment_status,
        r.payment_method,
        r.paid_at,
        r.cancelled,
        r.no_show,
        r.doctolib_appointment_id,
        r.import_keep,
        r.created_at
      );
    }

    if (data.practitioner) {
      const pr = data.practitioner;
      db.prepare(
        `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        pr.name ?? null,
        pr.title ?? null,
        pr.address ?? null,
        pr.city ?? null,
        pr.postalCode ?? null,
        pr.phone ?? null,
        pr.email ?? null,
        pr.siret ?? null,
        pr.adeli ?? null,
        pr.signaturePath ?? null,
        pr.updatedAt ?? null
      );
    }

    const insInvoice = db.prepare(
      `INSERT INTO invoices (id, patient_id, patient_name, manual_recipient, recipient_top_info_segments, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const i of invoices) {
      insInvoice.run(
        i.id,
        i.patientId ?? null,
        i.patientName ?? null,
        i.manualRecipient ? JSON.stringify(i.manualRecipient) : null,
        i.recipientTopInfoSegments ? JSON.stringify(i.recipientTopInfoSegments) : null,
        JSON.stringify(i.sessions),
        i.totalAmount,
        i.totalDuration,
        i.periodStart ?? null,
        i.periodEnd ?? null,
        i.createdAt,
        i.savedPath ?? null,
        i.paymentStatus ?? null,
        i.paymentMethod ?? null,
        i.paidAt ?? null,
        i.invoiceIdentifier ?? null
      );
    }

    const insQuote = db.prepare(
      `INSERT INTO quotes (id, patient_id, patient_name, manual_recipient, sessions, total_amount, total_duration, created_at, saved_path, quote_validity_days, payment_conditions, quote_identifier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const q of quotes) {
      insQuote.run(
        q.id,
        q.patientId ?? null,
        q.patientName ?? null,
        q.manualRecipient ? JSON.stringify(q.manualRecipient) : null,
        JSON.stringify(q.sessions),
        q.totalAmount,
        q.totalDuration,
        q.createdAt,
        q.savedPath ?? null,
        q.quoteValidityDays ?? null,
        q.paymentConditions ?? null,
        q.quoteIdentifier ?? null
      );
    }

    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
      'invoiceCountersByYear',
      JSON.stringify(data.invoiceCountersByYear ?? {})
    );
    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
      'quoteCountersByYear',
      JSON.stringify(data.quoteCountersByYear ?? {})
    );

    const maxPatientId = (
      db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM patients').get() as { m: number }
    ).m;
    const maxSessionId = (
      db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM billing_sessions').get() as { m: number }
    ).m;
    const maxInvoiceId = (
      db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM invoices').get() as { m: number }
    ).m;
    const maxQuoteId = (
      db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM quotes').get() as { m: number }
    ).m;
    db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('patients', ?)").run(
      maxPatientId
    );
    db.prepare(
      "INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('billing_sessions', ?)"
    ).run(maxSessionId);
    db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('invoices', ?)").run(
      maxInvoiceId
    );
    db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('quotes', ?)").run(
      maxQuoteId
    );

    db.exec('COMMIT');
  } catch (e) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore rollback after failed open/transaction */
    }
    restrictSqliteDbFilePermissions(dbPath);
    db.close();
    console.error('Import failed:', e);
    process.exit(1);
  }

  restrictSqliteDbFilePermissions(dbPath);
  db.close();

  console.log('Import completed successfully.');
  console.log('  JSON file:', jsonPath);
  console.log('  Database:', dbPath);
  console.log('  Patients:', data.patients?.length ?? 0);
  console.log('  Billing sessions:', data.billingSessions?.length ?? 0);
  console.log('  Invoices:', data.invoices?.length ?? 0);
  console.log('  Quotes:', data.quotes?.length ?? 0);
  if (data.practitioner) {
    console.log('  Practitioner: imported');
  }
}

importFromJson();
