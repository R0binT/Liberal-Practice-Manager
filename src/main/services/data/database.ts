import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';
import { app } from 'electron';

import type { Patient, BillingSession, Practitioner, Invoice, Quote } from '../../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../../shared/types';
import type { AuditLogEntry, AuditLogFilters } from '../../../shared/types/gdpr';

import { SCHEMA_SQL, SCHEMA_MIGRATIONS } from './schema';

interface DatabaseData {
  patients: Patient[];
  billingSessions: BillingSession[];
  invoices: Invoice[];
  quotes: Quote[];
  practitioner?: Practitioner;
  nextPatientId: number;
  nextSessionId: number;
  nextInvoiceId: number;
  nextQuoteId: number;
  invoiceCountersByYear: { [year: string]: number };
  quoteCountersByYear: { [year: string]: number };
}

type DatabaseInstance = Database.Database;

class DatabaseManager {
  private dbPath: string;
  private db: DatabaseInstance | null = null;

  // Cached sorted results (invalidated on mutations)
  private cachedSortedPatients: Patient[] | null = null;
  private cachedSortedInvoices: Invoice[] | null = null;
  private cachedSortedQuotes: Quote[] | null = null;

  constructor() {
    this.dbPath = path.join(app.getPath('userData'), 'facturation.db');
  }

  private getDb(): DatabaseInstance {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  private invalidateCaches(): void {
    this.cachedSortedPatients = null;
    this.cachedSortedInvoices = null;
    this.cachedSortedQuotes = null;
  }

  async initialize(): Promise<void> {
    try {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Possible locations for the legacy JSON file:
      // 1. Current app's userData directory (same folder as the DB)
      // 2. Old app directory "Facturation Psychologue" (from previous version of the app)
      const legacyJsonCandidates = [
        path.join(dir, 'facturation.json'),
        path.join(
          process.platform === 'win32'
            ? path.join(os.homedir(), 'AppData', 'Roaming')
            : process.platform === 'darwin'
              ? path.join(os.homedir(), 'Library', 'Application Support')
              : path.join(os.homedir(), '.config'),
          'Facturation Psychologue',
          'facturation.json'
        ),
      ];

      // Only reset DB when explicitly requested via DEV_RESET_DB=true (npm run dev)
      if (process.env.DEV_RESET_DB === 'true') {
        console.log('[DEV] Resetting database to simulate first launch...');
        // Delete existing DB files (main + WAL/SHM)
        for (const suffix of ['', '-wal', '-shm']) {
          const file = this.dbPath + suffix;
          if (fs.existsSync(file)) {
            fs.unlinkSync(file);
          }
        }
        // Restore any .migrated files back to .json so the migration can re-run
        for (const candidate of legacyJsonCandidates) {
          const migratedPath = candidate + '.migrated';
          if (fs.existsSync(migratedPath) && !fs.existsSync(candidate)) {
            fs.renameSync(migratedPath, candidate);
            console.log(`[DEV] Restored ${migratedPath} → ${candidate}`);
          }
        }
      }

      this.db = new Database(this.dbPath);
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('foreign_keys = ON');

      this.getDb().exec(SCHEMA_SQL);

      // Run schema migrations (each migration is idempotent / checks for existence)
      for (const migration of SCHEMA_MIGRATIONS) {
        try {
          this.getDb().exec(migration);
        } catch {
          // Ignore errors (e.g. column already exists)
        }
      }

      // Migrate from legacy JSON file if it exists and DB is empty (first launch after upgrade)
      const legacyJsonPath = legacyJsonCandidates.find(p => fs.existsSync(p));
      if (legacyJsonPath) {
        console.log(`Legacy JSON file found at: ${legacyJsonPath}`);
        const patientsCount = (
          this.getDb().prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number }
        ).c;
        const sessionsCount = (
          this.getDb().prepare('SELECT COUNT(*) as c FROM billing_sessions').get() as { c: number }
        ).c;
        const invoicesCount = (
          this.getDb().prepare('SELECT COUNT(*) as c FROM invoices').get() as { c: number }
        ).c;
        const quotesCount = (
          this.getDb().prepare('SELECT COUNT(*) as c FROM quotes').get() as { c: number }
        ).c;
        const dbIsEmpty =
          patientsCount === 0 && sessionsCount === 0 && invoicesCount === 0 && quotesCount === 0;

        if (dbIsEmpty) {
          console.log('Empty database detected — migrating data from legacy JSON...');
          const fileData = await fs.promises.readFile(legacyJsonPath, 'utf-8');
          const data = JSON.parse(fileData) as DatabaseData;
          this.importData(data);
          console.log('Migration from JSON complete. Renaming legacy file...');
          try {
            fs.renameSync(legacyJsonPath, legacyJsonPath + '.migrated');
            console.log(`Legacy JSON file renamed to ${legacyJsonPath}.migrated`);
          } catch (err) {
            console.error('Failed to rename legacy JSON file:', err);
          }
        }
      }

      this.invalidateCaches();
    } catch (error) {
      console.error('Failed to initialize database:', error);
      if (this.db) {
        this.db.close();
        this.db = null;
      }
      throw error;
    }
  }

  // --- Patient row mapping ---
  private patientToRow(p: Patient): Record<string, unknown> {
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
      consent_given_at: p.consentGivenAt ?? null,
      created_at: p.createdAt ?? new Date().toISOString(),
      updated_at: p.updatedAt ?? new Date().toISOString(),
    };
  }

  private rowToPatient(row: Record<string, unknown>): Patient {
    return {
      id: row.id as number,
      firstName: row.first_name as string,
      lastName: row.last_name as string,
      dateOfBirth: (row.date_of_birth as string) ?? undefined,
      address: (row.address as string) ?? undefined,
      city: (row.city as string) ?? undefined,
      postalCode: (row.postal_code as string) ?? undefined,
      phone: (row.phone as string) ?? undefined,
      email: (row.email as string) ?? undefined,
      socialSecurityNumber: (row.social_security_number as string) ?? undefined,
      doctolibId: (row.doctolib_id as string) ?? undefined,
      notes: (row.notes as string) ?? undefined,
      consentGivenAt: (row.consent_given_at as string) ?? undefined,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }

  // --- Billing session row mapping ---
  private sessionToRow(s: BillingSession): Record<string, unknown> {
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
      created_at: s.createdAt ?? new Date().toISOString(),
    };
  }

  private rowToSession(row: Record<string, unknown>): BillingSession {
    return {
      id: row.id as number,
      patientId: row.patient_id as number,
      date: row.date as string,
      duration: row.duration as number,
      price: row.price as number,
      quantity: (row.quantity as number) ?? undefined,
      notes: (row.notes as string) ?? undefined,
      paymentStatus: (row.payment_status as PaymentStatus) ?? undefined,
      paymentMethod: (row.payment_method as PaymentMethod) ?? undefined,
      paidAt: (row.paid_at as string) ?? undefined,
      cancelled: (row.cancelled as number) === 1,
      createdAt: row.created_at as string,
    };
  }

  // --- Meta (counters) ---
  private getMeta(key: string): string | undefined {
    const row = this.getDb().prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  private setMeta(key: string, value: string): void {
    this.getDb().prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value);
  }

  // --- Email OAuth2 config ---
  getEmailOAuth2Config(): { email: string; refreshToken: string } | null {
    const email = this.getMeta('emailOAuth2Email');
    const refreshToken = this.getMeta('emailOAuth2RefreshToken');
    if (!email || !refreshToken) return null;
    return { email, refreshToken };
  }

  saveEmailOAuth2Config(email: string, refreshToken: string): void {
    this.setMeta('emailOAuth2Email', email);
    this.setMeta('emailOAuth2RefreshToken', refreshToken);
  }

  clearEmailOAuth2Config(): void {
    const db = this.getDb();
    db.prepare("DELETE FROM meta WHERE key = 'emailOAuth2Email'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailOAuth2RefreshToken'").run();
    // Also clean up old app password config if it exists
    db.prepare("DELETE FROM meta WHERE key = 'emailGmailAddress'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailGmailAppPassword'").run();
  }

  // --- Public meta accessors (used by auth/gdpr handlers) ---
  getMetaValue(key: string): string | undefined {
    return this.getMeta(key);
  }

  setMetaValue(key: string, value: string): void {
    this.setMeta(key, value);
  }

  // --- Raw SQL helpers ---
  runRawUpdate(sql: string, params: unknown[]): void {
    this.getDb()
      .prepare(sql)
      .run(...params);
  }

  // --- Audit log ---
  insertAuditLog(entry: {
    timestamp: string;
    action: string;
    entityType: string;
    entityId: number | null;
    details: string | null;
    createdAt: string;
  }): void {
    this.getDb()
      .prepare(
        'INSERT INTO audit_log (timestamp, action, entity_type, entity_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(
        entry.timestamp,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.details,
        entry.createdAt
      );
  }

  getAuditLog(filters?: AuditLogFilters): AuditLogEntry[] {
    let sql = 'SELECT * FROM audit_log WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.startDate) {
      sql += ' AND timestamp >= ?';
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      sql += ' AND timestamp <= ?';
      params.push(filters.endDate);
    }
    if (filters?.action) {
      sql += ' AND action = ?';
      params.push(filters.action);
    }
    if (filters?.entityType) {
      sql += ' AND entity_type = ?';
      params.push(filters.entityType);
    }
    if (filters?.entityId !== undefined) {
      sql += ' AND entity_id = ?';
      params.push(filters.entityId);
    }

    sql += ' ORDER BY timestamp DESC';

    if (filters?.limit) {
      sql += ' LIMIT ?';
      params.push(filters.limit);
    }
    if (filters?.offset) {
      sql += ' OFFSET ?';
      params.push(filters.offset);
    }

    const rows = this.getDb()
      .prepare(sql)
      .all(...params) as Record<string, unknown>[];
    return rows.map(r => ({
      id: r.id as number,
      timestamp: r.timestamp as string,
      action: r.action as AuditLogEntry['action'],
      entityType: r.entity_type as AuditLogEntry['entityType'],
      entityId: (r.entity_id as number) ?? undefined,
      details: (r.details as string) ?? undefined,
      createdAt: r.created_at as string,
    }));
  }

  getAuditLogCount(filters?: AuditLogFilters): number {
    let sql = 'SELECT COUNT(*) as c FROM audit_log WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.startDate) {
      sql += ' AND timestamp >= ?';
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      sql += ' AND timestamp <= ?';
      params.push(filters.endDate);
    }
    if (filters?.action) {
      sql += ' AND action = ?';
      params.push(filters.action);
    }
    if (filters?.entityType) {
      sql += ' AND entity_type = ?';
      params.push(filters.entityType);
    }
    if (filters?.entityId !== undefined) {
      sql += ' AND entity_id = ?';
      params.push(filters.entityId);
    }

    const row = this.getDb()
      .prepare(sql)
      .get(...params) as { c: number };
    return row.c;
  }

  purgeExpiredAuditLogs(months: number): number {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    const result = this.getDb()
      .prepare('DELETE FROM audit_log WHERE timestamp < ?')
      .run(cutoff.toISOString());
    return result.changes;
  }

  // --- GDPR helpers ---
  getInvoiceSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb()
      .prepare('SELECT saved_path FROM invoices WHERE patient_id = ? AND saved_path IS NOT NULL')
      .all(patientId) as { saved_path: string }[];
    return rows.map(r => r.saved_path);
  }

  getQuoteSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb()
      .prepare('SELECT saved_path FROM quotes WHERE patient_id = ? AND saved_path IS NOT NULL')
      .all(patientId) as { saved_path: string }[];
    return rows.map(r => r.saved_path);
  }

  anonymizePatientInInvoices(patientId: number): void {
    this.getDb()
      .prepare('UPDATE invoices SET patient_name = ?, patient_id = NULL WHERE patient_id = ?')
      .run('[SUPPRIMÉ]', patientId);
    this.invalidateCaches();
  }

  anonymizePatientInQuotes(patientId: number): void {
    this.getDb()
      .prepare('UPDATE quotes SET patient_name = ?, patient_id = NULL WHERE patient_id = ?')
      .run('[SUPPRIMÉ]', patientId);
    this.invalidateCaches();
  }

  getExpiredPatientIds(retentionMonths: number): number[] {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - retentionMonths);
    const cutoffStr = cutoff.toISOString();

    // A patient is "expired" if:
    // - Their updated_at is older than the cutoff
    // - They have no billing sessions newer than the cutoff
    const rows = this.getDb()
      .prepare(
        `SELECT p.id FROM patients p
         WHERE p.updated_at < ?
         AND NOT EXISTS (
           SELECT 1 FROM billing_sessions bs
           WHERE bs.patient_id = p.id AND bs.date > ?
         )`
      )
      .all(cutoffStr, cutoffStr) as { id: number }[];
    return rows.map(r => r.id);
  }

  // --- Patient CRUD ---
  getAllPatients(): Patient[] {
    if (this.cachedSortedPatients) return this.cachedSortedPatients;
    const rows = this.getDb()
      .prepare('SELECT * FROM patients ORDER BY last_name ASC, first_name ASC')
      .all() as Record<string, unknown>[];
    this.cachedSortedPatients = rows.map(r => this.rowToPatient(r));
    return this.cachedSortedPatients;
  }

  getPatientById(id: number): Patient | undefined {
    const row = this.getDb().prepare('SELECT * FROM patients WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToPatient(row) : undefined;
  }

  findPatientByName(firstName: string, lastName: string): Patient | undefined {
    const normalize = (str: string) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const nFirst = normalize(firstName);
    const nLast = normalize(lastName);
    const rows = this.getDb().prepare('SELECT * FROM patients').all() as Record<string, unknown>[];
    return rows
      .map(r => this.rowToPatient(r))
      .find(p => normalize(p.firstName) === nFirst && normalize(p.lastName) === nLast);
  }

  findPatientByDoctolibId(doctolibId: string): Patient | undefined {
    if (!doctolibId) return undefined;
    const row = this.getDb()
      .prepare('SELECT * FROM patients WHERE doctolib_id = ?')
      .get(doctolibId) as Record<string, unknown> | undefined;
    return row ? this.rowToPatient(row) : undefined;
  }

  createPatient(patient: Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>): Patient {
    const now = new Date().toISOString();
    const p: Patient = { ...patient, createdAt: now, updatedAt: now };
    const row = this.patientToRow(p);
    const stmt = this.getDb().prepare(
      `INSERT INTO patients (first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const result = stmt.run(
      row.first_name,
      row.last_name,
      row.date_of_birth,
      row.address,
      row.city,
      row.postal_code,
      row.phone,
      row.email,
      row.social_security_number,
      row.doctolib_id,
      row.notes,
      row.created_at,
      row.updated_at
    );
    const newPatient: Patient = {
      ...patient,
      id: result.lastInsertRowid as number,
      createdAt: now,
      updatedAt: now,
    };
    this.invalidateCaches();
    return newPatient;
  }

  updatePatient(id: number, patient: Partial<Omit<Patient, 'id' | 'createdAt'>>): Patient {
    const existing = this.getPatientById(id);
    if (!existing) throw new Error(`Patient with id ${id} not found`);
    const updated: Patient = {
      ...existing,
      ...patient,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    const row = this.patientToRow(updated);
    this.getDb()
      .prepare(
        `UPDATE patients SET first_name=?, last_name=?, date_of_birth=?, address=?, city=?, postal_code=?, phone=?, email=?, social_security_number=?, doctolib_id=?, notes=?, updated_at=? WHERE id=?`
      )
      .run(
        row.first_name,
        row.last_name,
        row.date_of_birth,
        row.address,
        row.city,
        row.postal_code,
        row.phone,
        row.email,
        row.social_security_number,
        row.doctolib_id,
        row.notes,
        row.updated_at,
        id
      );
    this.invalidateCaches();
    return updated;
  }

  deletePatient(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM patients WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.invalidateCaches();
    return true;
  }

  // --- Billing session CRUD ---
  createBillingSession(session: Omit<BillingSession, 'id' | 'createdAt'>): BillingSession {
    const now = new Date().toISOString();
    const s: BillingSession = { ...session, createdAt: now };
    const row = this.sessionToRow(s);
    const stmt = this.getDb().prepare(
      `INSERT INTO billing_sessions (patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const res = stmt.run(
      row.patient_id,
      row.date,
      row.duration,
      row.price,
      row.quantity,
      row.notes,
      row.payment_status,
      row.payment_method,
      row.paid_at,
      row.cancelled,
      row.created_at
    );
    const newSession: BillingSession = {
      ...session,
      id: res.lastInsertRowid as number,
      createdAt: now,
    };
    return newSession;
  }

  getBillingSessionsByPatient(patientId: number): BillingSession[] {
    const rows = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE patient_id = ? ORDER BY date DESC')
      .all(patientId) as Record<string, unknown>[];
    return rows.map(r => this.rowToSession(r));
  }

  findBillingSessionByPatientAndDate(patientId: number, date: string): BillingSession | undefined {
    const targetDate = new Date(date);
    const toleranceMs = 5 * 60 * 1000;
    const rows = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE patient_id = ?')
      .all(patientId) as Record<string, unknown>[];
    const found = rows.find(r => {
      const sessionDate = new Date(r.date as string);
      return Math.abs(sessionDate.getTime() - targetDate.getTime()) <= toleranceMs;
    });
    return found ? this.rowToSession(found) : undefined;
  }

  getAllBillingSessions(): (BillingSession & { patient: Patient })[] {
    const rows = this.getDb()
      .prepare(
        `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
         FROM billing_sessions s JOIN patients p ON s.patient_id = p.id ORDER BY s.date DESC`
      )
      .all() as Record<string, unknown>[];
    return rows.map(r => {
      const session = this.rowToSession(r);
      const patient: Patient = {
        id: r.p_id as number,
        firstName: r.p_first_name as string,
        lastName: r.p_last_name as string,
      };
      return { ...session, patient };
    });
  }

  updateBillingSession(
    id: number,
    session: Partial<Omit<BillingSession, 'id' | 'createdAt'>>
  ): BillingSession {
    const existingRow = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existingRow) throw new Error(`Billing session with id ${id} not found`);
    const existing = this.rowToSession(existingRow);
    const updated: BillingSession = {
      ...existing,
      ...session,
      id: existing.id,
      createdAt: existing.createdAt,
    };
    const row = this.sessionToRow(updated);
    this.getDb()
      .prepare(
        `UPDATE billing_sessions SET patient_id=?, date=?, duration=?, price=?, quantity=?, notes=?, payment_status=?, payment_method=?, paid_at=?, cancelled=?, created_at=? WHERE id=?`
      )
      .run(
        row.patient_id,
        row.date,
        row.duration,
        row.price,
        row.quantity,
        row.notes,
        row.payment_status,
        row.payment_method,
        row.paid_at,
        row.cancelled,
        row.created_at,
        id
      );
    this.updateInvoiceStatusBasedOnSessions(id);
    return updated;
  }

  private updateInvoiceStatusBasedOnSessions(sessionId: number): void {
    const invoices = this.getDb().prepare('SELECT * FROM invoices').all() as Record<
      string,
      unknown
    >[];
    for (const inv of invoices) {
      const sessions: BillingSession[] = JSON.parse(inv.sessions as string);
      if (!sessions.some(s => s.id === sessionId)) continue;
      const updatedSessions = sessions.map(s => {
        if (s.id === sessionId) {
          const row = this.getDb()
            .prepare('SELECT * FROM billing_sessions WHERE id = ?')
            .get(sessionId) as Record<string, unknown> | undefined;
          return row ? this.rowToSession(row) : s;
        }
        return s;
      });
      const allPaid = updatedSessions.every(s => s.paymentStatus === PaymentStatus.PAID);
      let paymentStatus = inv.payment_status as string;
      let paymentMethod = inv.payment_method as string | null;
      let paidAt = inv.paid_at as string | null;
      if (allPaid && paymentStatus !== PaymentStatus.PAID) {
        paymentStatus = PaymentStatus.PAID;
        paidAt = new Date().toISOString();
        const methods = updatedSessions.map(s => s.paymentMethod).filter(Boolean);
        if (methods.length > 0 && new Set(methods).size === 1) paymentMethod = methods[0] as string;
      } else if (!allPaid && paymentStatus === PaymentStatus.PAID) {
        paymentStatus = PaymentStatus.UNPAID;
        paymentMethod = null;
        paidAt = null;
      }
      this.getDb()
        .prepare(
          'UPDATE invoices SET sessions=?, payment_status=?, payment_method=?, paid_at=? WHERE id=?'
        )
        .run(JSON.stringify(updatedSessions), paymentStatus, paymentMethod, paidAt, inv.id);
    }
    this.invalidateCaches();
  }

  deleteBillingSession(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM billing_sessions WHERE id = ?').run(id);
    return result.changes > 0;
  }

  // --- Practitioner ---
  getPractitioner(): Practitioner | undefined {
    const row = this.getDb().prepare('SELECT * FROM practitioner WHERE id = 1').get() as
      | Record<string, unknown>
      | undefined;
    if (!row) return undefined;
    return {
      id: 1,
      name: row.name as string | undefined,
      title: row.title as string | undefined,
      address: row.address as string | undefined,
      city: row.city as string | undefined,
      postalCode: row.postal_code as string | undefined,
      phone: row.phone as string | undefined,
      email: row.email as string | undefined,
      siret: row.siret as string | undefined,
      adeli: row.adeli as string | undefined,
      signaturePath: row.signature_path as string | undefined,
      updatedAt: row.updated_at as string | undefined,
    };
  }

  updatePractitioner(practitioner: Partial<Omit<Practitioner, 'id' | 'updatedAt'>>): Practitioner {
    const now = new Date().toISOString();
    const existing = this.getPractitioner();
    const merged = existing
      ? { ...existing, ...practitioner, id: 1, updatedAt: now }
      : ({ ...practitioner, id: 1, updatedAt: now } as Practitioner);
    this.getDb()
      .prepare(
        `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, title=excluded.title, address=excluded.address, city=excluded.city, postal_code=excluded.postal_code, phone=excluded.phone, email=excluded.email, siret=excluded.siret, adeli=excluded.adeli, signature_path=excluded.signature_path, updated_at=excluded.updated_at`
      )
      .run(
        merged.name ?? null,
        merged.title ?? null,
        merged.address ?? null,
        merged.city ?? null,
        merged.postalCode ?? null,
        merged.phone ?? null,
        merged.email ?? null,
        merged.siret ?? null,
        merged.adeli ?? null,
        merged.signaturePath ?? null,
        merged.updatedAt ?? null
      );
    return merged;
  }

  // --- Invoice ---
  private rowToInvoice(row: Record<string, unknown>): Invoice {
    return {
      id: row.id as number,
      patientId: (row.patient_id as number) ?? undefined,
      patientName: (row.patient_name as string) ?? undefined,
      manualRecipient: row.manual_recipient
        ? (JSON.parse(row.manual_recipient as string) as Invoice['manualRecipient'])
        : undefined,
      recipientTopInfoSegments: row.recipient_top_info_segments
        ? (JSON.parse(
            row.recipient_top_info_segments as string
          ) as Invoice['recipientTopInfoSegments'])
        : undefined,
      sessions: JSON.parse(row.sessions as string) as BillingSession[],
      totalAmount: row.total_amount as number,
      totalDuration: row.total_duration as number,
      periodStart: (row.period_start as string) ?? undefined,
      periodEnd: (row.period_end as string) ?? undefined,
      createdAt: row.created_at as string,
      savedPath: (row.saved_path as string) ?? undefined,
      paymentStatus: (row.payment_status as PaymentStatus) ?? undefined,
      paymentMethod: (row.payment_method as PaymentMethod) ?? undefined,
      paidAt: (row.paid_at as string) ?? undefined,
      invoiceIdentifier: (row.invoice_identifier as string) ?? undefined,
    };
  }

  createInvoice(invoice: Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>): Invoice {
    const now = new Date().toISOString();
    const year = new Date(now).getFullYear().toString();
    const countersJson = this.getMeta('invoiceCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    counters[year] = (counters[year] ?? 0) + 1;
    this.setMeta('invoiceCountersByYear', JSON.stringify(counters));
    const num = counters[year];
    const invoiceIdentifier = `facture-${year}-${num.toString().padStart(3, '0')}`;

    this.getDb()
      .prepare(
        `INSERT INTO invoices (patient_id, patient_name, manual_recipient, recipient_top_info_segments, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoice.patientId ?? null,
        invoice.patientName ?? null,
        invoice.manualRecipient ? JSON.stringify(invoice.manualRecipient) : null,
        invoice.recipientTopInfoSegments ? JSON.stringify(invoice.recipientTopInfoSegments) : null,
        JSON.stringify(invoice.sessions),
        invoice.totalAmount,
        invoice.totalDuration,
        invoice.periodStart ?? null,
        invoice.periodEnd ?? null,
        now,
        invoice.savedPath ?? null,
        invoice.paymentStatus ?? null,
        invoice.paymentMethod ?? null,
        invoice.paidAt ?? null,
        invoiceIdentifier
      );
    const id = this.getDb().prepare('SELECT last_insert_rowid() as id').get() as { id: number };
    this.invalidateCaches();
    return {
      ...invoice,
      id: id.id,
      createdAt: now,
      invoiceIdentifier,
    };
  }

  getAllInvoices(): Invoice[] {
    if (this.cachedSortedInvoices) return this.cachedSortedInvoices;
    const rows = this.getDb()
      .prepare('SELECT * FROM invoices ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    this.cachedSortedInvoices = rows.map(r => this.rowToInvoice(r));
    return this.cachedSortedInvoices;
  }

  getNextInvoiceIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const countersJson = this.getMeta('invoiceCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    const next = (counters[year] ?? 0) + 1;
    return `facture-${year}-${next.toString().padStart(3, '0')}`;
  }

  getInvoiceById(id: number): Invoice | undefined {
    const row = this.getDb().prepare('SELECT * FROM invoices WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToInvoice(row) : undefined;
  }

  updateInvoice(id: number, invoice: Partial<Invoice>): Invoice {
    const existing = this.getInvoiceById(id);
    if (!existing) throw new Error(`Invoice with id ${id} not found`);
    const updated: Invoice = {
      ...existing,
      ...invoice,
      id: existing.id,
      createdAt: existing.createdAt,
      invoiceIdentifier: existing.invoiceIdentifier,
    };
    this.getDb()
      .prepare(
        `UPDATE invoices SET patient_id=?, patient_name=?, manual_recipient=?, recipient_top_info_segments=?, sessions=?, total_amount=?, total_duration=?, period_start=?, period_end=?, saved_path=?, payment_status=?, payment_method=?, paid_at=? WHERE id=?`
      )
      .run(
        updated.patientId ?? null,
        updated.patientName ?? null,
        updated.manualRecipient ? JSON.stringify(updated.manualRecipient) : null,
        updated.recipientTopInfoSegments ? JSON.stringify(updated.recipientTopInfoSegments) : null,
        JSON.stringify(updated.sessions),
        updated.totalAmount,
        updated.totalDuration,
        updated.periodStart ?? null,
        updated.periodEnd ?? null,
        updated.savedPath ?? null,
        updated.paymentStatus ?? null,
        updated.paymentMethod ?? null,
        updated.paidAt ?? null,
        id
      );
    this.invalidateCaches();
    return updated;
  }

  deleteInvoice(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM invoices WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.invalidateCaches();
    return true;
  }

  // --- Quote ---
  private rowToQuote(row: Record<string, unknown>): Quote {
    return {
      id: row.id as number,
      patientId: (row.patient_id as number) ?? undefined,
      patientName: (row.patient_name as string) ?? undefined,
      manualRecipient: row.manual_recipient
        ? (JSON.parse(row.manual_recipient as string) as Quote['manualRecipient'])
        : undefined,
      sessions: JSON.parse(row.sessions as string) as BillingSession[],
      totalAmount: row.total_amount as number,
      totalDuration: row.total_duration as number,
      createdAt: row.created_at as string,
      savedPath: (row.saved_path as string) ?? undefined,
      quoteValidityDays: (row.quote_validity_days as number) ?? undefined,
      paymentConditions: (row.payment_conditions as string) ?? undefined,
      quoteIdentifier: (row.quote_identifier as string) ?? undefined,
    };
  }

  createQuote(quote: Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>): Quote {
    const now = new Date().toISOString();
    const year = new Date(now).getFullYear().toString();
    const countersJson = this.getMeta('quoteCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    counters[year] = (counters[year] ?? 0) + 1;
    this.setMeta('quoteCountersByYear', JSON.stringify(counters));
    const num = counters[year];
    const quoteIdentifier = `devis-${year}-${num.toString().padStart(3, '0')}`;

    this.getDb()
      .prepare(
        `INSERT INTO quotes (patient_id, patient_name, manual_recipient, sessions, total_amount, total_duration, created_at, saved_path, quote_validity_days, payment_conditions, quote_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        quote.patientId ?? null,
        quote.patientName ?? null,
        quote.manualRecipient ? JSON.stringify(quote.manualRecipient) : null,
        JSON.stringify(quote.sessions),
        quote.totalAmount,
        quote.totalDuration,
        now,
        quote.savedPath ?? null,
        quote.quoteValidityDays ?? null,
        quote.paymentConditions ?? null,
        quoteIdentifier
      );
    const id = this.getDb().prepare('SELECT last_insert_rowid() as id').get() as { id: number };
    this.invalidateCaches();
    return {
      ...quote,
      id: id.id,
      createdAt: now,
      quoteIdentifier,
    };
  }

  getAllQuotes(): Quote[] {
    if (this.cachedSortedQuotes) return this.cachedSortedQuotes;
    const rows = this.getDb()
      .prepare('SELECT * FROM quotes ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    this.cachedSortedQuotes = rows.map(r => this.rowToQuote(r));
    return this.cachedSortedQuotes;
  }

  getNextQuoteIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const countersJson = this.getMeta('quoteCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    const next = (counters[year] ?? 0) + 1;
    return `devis-${year}-${next.toString().padStart(3, '0')}`;
  }

  getQuoteById(id: number): Quote | undefined {
    const row = this.getDb().prepare('SELECT * FROM quotes WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToQuote(row) : undefined;
  }

  updateQuote(id: number, quote: Partial<Quote>): Quote {
    const existing = this.getQuoteById(id);
    if (!existing) throw new Error(`Quote with id ${id} not found`);
    const updated: Quote = {
      ...existing,
      ...quote,
      id: existing.id,
      createdAt: existing.createdAt,
      quoteIdentifier: existing.quoteIdentifier,
    };
    this.getDb()
      .prepare(
        `UPDATE quotes SET patient_id=?, patient_name=?, manual_recipient=?, sessions=?, total_amount=?, total_duration=?, saved_path=?, quote_validity_days=?, payment_conditions=? WHERE id=?`
      )
      .run(
        updated.patientId ?? null,
        updated.patientName ?? null,
        updated.manualRecipient ? JSON.stringify(updated.manualRecipient) : null,
        JSON.stringify(updated.sessions),
        updated.totalAmount,
        updated.totalDuration,
        updated.savedPath ?? null,
        updated.quoteValidityDays ?? null,
        updated.paymentConditions ?? null,
        id
      );
    this.invalidateCaches();
    return updated;
  }

  deleteQuote(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM quotes WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.invalidateCaches();
    return true;
  }

  // --- Export / Import (same shape as before for compatibility) ---
  exportData(): DatabaseData {
    const patients = (
      this.getDb().prepare('SELECT * FROM patients').all() as Record<string, unknown>[]
    ).map(r => this.rowToPatient(r));
    const billingSessions = (
      this.getDb().prepare('SELECT * FROM billing_sessions').all() as Record<string, unknown>[]
    ).map(r => this.rowToSession(r));
    const invoices = (
      this.getDb().prepare('SELECT * FROM invoices').all() as Record<string, unknown>[]
    ).map(r => this.rowToInvoice(r));
    const quotes = (
      this.getDb().prepare('SELECT * FROM quotes').all() as Record<string, unknown>[]
    ).map(r => this.rowToQuote(r));
    const practitioner = this.getPractitioner();
    const nextPatientId = Math.max(1, ...patients.map(p => p.id ?? 0)) + 1;
    const nextSessionId = Math.max(1, ...billingSessions.map(s => s.id ?? 0)) + 1;
    const nextInvoiceId = Math.max(1, ...invoices.map(i => i.id ?? 0)) + 1;
    const nextQuoteId = Math.max(1, ...quotes.map(q => q.id ?? 0)) + 1;
    const invoiceCountersByYear = JSON.parse(this.getMeta('invoiceCountersByYear') ?? '{}') as {
      [year: string]: number;
    };
    const quoteCountersByYear = JSON.parse(this.getMeta('quoteCountersByYear') ?? '{}') as {
      [year: string]: number;
    };

    return {
      patients,
      billingSessions,
      invoices,
      quotes,
      practitioner,
      nextPatientId,
      nextSessionId,
      nextInvoiceId,
      nextQuoteId,
      invoiceCountersByYear,
      quoteCountersByYear,
    };
  }

  importData(data: DatabaseData): void {
    if (!data || typeof data !== 'object') throw new Error('Invalid data format');

    const db = this.getDb();
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM patients').run();
      db.prepare('DELETE FROM billing_sessions').run();
      db.prepare('DELETE FROM invoices').run();
      db.prepare('DELETE FROM quotes').run();
      db.prepare('DELETE FROM practitioner').run();
      db.prepare('DELETE FROM meta').run();

      const insPatient = db.prepare(
        `INSERT INTO patients (id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of data.patients ?? []) {
        const r = this.patientToRow(p);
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
        `INSERT INTO billing_sessions (id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of data.billingSessions ?? []) {
        const r = this.sessionToRow(s);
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
      for (const i of data.invoices ?? []) {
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
      for (const q of data.quotes ?? []) {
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

      this.setMeta('invoiceCountersByYear', JSON.stringify(data.invoiceCountersByYear ?? {}));
      this.setMeta('quoteCountersByYear', JSON.stringify(data.quoteCountersByYear ?? {}));

      // Update sqlite_sequence so next AUTOINCREMENT ids don't conflict after import
      const maxPatientId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM patients').get() as {
        m: number;
      };
      const maxSessionId = db
        .prepare('SELECT COALESCE(MAX(id), 0) as m FROM billing_sessions')
        .get() as { m: number };
      const maxInvoiceId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM invoices').get() as {
        m: number;
      };
      const maxQuoteId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM quotes').get() as {
        m: number;
      };
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('patients', ?)").run(
        maxPatientId.m
      );
      db.prepare(
        "INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('billing_sessions', ?)"
      ).run(maxSessionId.m);
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('invoices', ?)").run(
        maxInvoiceId.m
      );
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('quotes', ?)").run(
        maxQuoteId.m
      );

      db.exec('COMMIT');
      this.invalidateCaches();
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

export const dbManager = new DatabaseManager();
