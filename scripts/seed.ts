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
import { PaymentMethod, PaymentStatus } from '../apps/desktop/src/shared/types';
import { getDbPathForScripts, SCHEMA_SQL } from '../apps/desktop/src/main/adapters/persistence/schema';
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

function seedDatabase() {
  const isScreenshotFakeData = process.env.SCREENSHOT_FAKE_DATA === '1';
  const dbPath = getDbPathForScripts();
  const dir = path.dirname(dbPath);

  if (isDatabaseEncrypted(dbPath)) {
    console.error('❌ Database is SQLCipher-encrypted. CLI scripts cannot access encrypted databases.');
    console.error('   Use `npm run wipe` to remove the database, or access data through the app.');
    process.exit(1);
  }

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  applySqliteSecurityPragmas(db);
  db.exec(SCHEMA_SQL);

  try {
    const row = db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number };
    if (row.c > 0) {
      console.log('⚠️  Database already contains data. Skipping seed.');
      console.log(`   To reseed, run: npm run wipe, then npm run seed`);
      restrictSqliteDbFilePermissions(dbPath);
      db.close();
      return;
    }
  } catch {
    // Tables might not exist yet
  }

  const firstNames = isScreenshotFakeData
    ? ['Demo', 'Sample', 'Test', 'Mock', 'Alpha', 'Beta', 'Gamma', 'Delta']
    : [
        'Marie',
        'Jean',
        'Pierre',
        'Sophie',
        'Nicolas',
        'Isabelle',
        'Thomas',
        'Julie',
        'François',
        'Camille',
        'Antoine',
        'Léa',
        'Alexandre',
        'Manon',
        'Maxime',
      ];

  const lastNames = isScreenshotFakeData
    ? ['Patient001', 'Patient002', 'Patient003', 'Patient004', 'ClientA', 'ClientB']
    : [
        'Martin',
        'Bernard',
        'Dubois',
        'Thomas',
        'Robert',
        'Richard',
        'Petit',
        'Durand',
        'Leroy',
        'Moreau',
        'Simon',
        'Laurent',
        'Lefebvre',
        'Michel',
        'Garcia',
      ];

  const cities = [
    { name: 'Paris', postalCode: '75001', address: '10 rue de Rivoli' },
    { name: 'Lyon', postalCode: '69001', address: '5 place Bellecour' },
    { name: 'Marseille', postalCode: '13001', address: '15 La Canebière' },
    { name: 'Toulouse', postalCode: '31000', address: '8 place du Capitole' },
    { name: 'Nice', postalCode: '06000', address: '12 promenade des Anglais' },
    { name: 'Nantes', postalCode: '44000', address: '30 rue Crébillon' },
    { name: 'Strasbourg', postalCode: '67000', address: '18 place Kléber' },
    { name: 'Montpellier', postalCode: '34000', address: '22 place de la Comédie' },
    { name: 'Bordeaux', postalCode: '33000', address: "14 cours de l'Intendance" },
    { name: 'Lille', postalCode: '59000', address: '5 place Rihour' },
    { name: 'Nîmes', postalCode: '30900', address: '61 Bis avenue Jean Jaurès' },
    { name: 'Rennes', postalCode: '35000', address: '10 rue de la Monnaie' },
  ];

  function randomDate(start: Date, end: Date): string {
    return new Date(
      start.getTime() + Math.random() * (end.getTime() - start.getTime())
    ).toISOString();
  }

  function randomAppointmentDateTime(start: Date, end: Date): string {
    const date = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
    const hour = Math.floor(Math.random() * 13) + 8;
    const minute = Math.floor(Math.random() * 4) * 15;
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  }

  function randomDateOfBirth(): string {
    const today = new Date();
    const age = Math.floor(Math.random() * (80 - 18 + 1)) + 18;
    const birthYear = today.getFullYear() - age;
    const birthMonth = Math.floor(Math.random() * 12);
    const birthDay = Math.floor(Math.random() * 28) + 1;
    return new Date(birthYear, birthMonth, birthDay).toISOString().split('T')[0];
  }

  function randomPhone(): string {
    const prefix = ['06', '07'][Math.floor(Math.random() * 2)];
    const number = Math.floor(10000000 + Math.random() * 90000000);
    const formatted =
      number
        .toString()
        .match(/.{1,2}/g)
        ?.join(' ') || number.toString();
    return `${prefix} ${formatted}`;
  }

  function randomEmail(firstName: string, lastName: string): string {
    if (isScreenshotFakeData) {
      return `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.test`;
    }
    const domain = ['gmail.com', 'orange.fr', 'free.fr', 'outlook.fr'][
      Math.floor(Math.random() * 4)
    ];
    return `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${domain}`;
  }

  function randomSSN(): string {
    if (isScreenshotFakeData) {
      const id = Math.floor(Math.random() * 10_000)
        .toString()
        .padStart(4, '0');
      return `FAKE-SSN-${id}`;
    }
    const sex = Math.random() > 0.5 ? 1 : 2;
    const year = (Math.floor(Math.random() * 100) % 100).toString().padStart(2, '0');
    const month = (Math.floor(Math.random() * 12) + 1).toString().padStart(2, '0');
    const dep = (Math.floor(Math.random() * 95) + 1).toString().padStart(2, '0');
    const rest = Math.floor(Math.random() * 1000000)
      .toString()
      .padStart(6, '0');
    const key = (97 - (parseInt(sex + year + month + dep + rest, 10) % 97))
      .toString()
      .padStart(2, '0');
    return `${sex} ${year} ${month} ${dep} ${rest} ${key}`;
  }

  const now = new Date();
  const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

  const patients: Patient[] = [];
  const numPatients = isScreenshotFakeData ? 15 : 200;

  for (let i = 0; i < numPatients; i++) {
    const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
    const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
    const city = cities[Math.floor(Math.random() * cities.length)];

    patients.push({
      id: i + 1,
      firstName,
      lastName,
      dateOfBirth: randomDateOfBirth(),
      address: city.address,
      city: city.name,
      postalCode: city.postalCode,
      phone: randomPhone(),
      email: randomEmail(firstName, lastName),
      socialSecurityNumber: randomSSN(),
      notes: Math.random() > 0.7 ? (isScreenshotFakeData ? 'Synthetic demo profile' : 'Patient régulier') : undefined,
      createdAt: randomDate(sixMonthsAgo, now),
      updatedAt: randomDate(sixMonthsAgo, now),
    });
  }

  const billingSessions: BillingSession[] = [];
  const durations = [45, 60, 90];
  const prices = [50, 60, 70, 80];
  const paymentMethods = [
    PaymentMethod.CASH,
    PaymentMethod.CREDIT_CARD,
    PaymentMethod.CHECK,
    PaymentMethod.BANK_TRANSFER,
    PaymentMethod.OTHER,
  ];

  const minAppts = isScreenshotFakeData ? 3 : 2;
  const maxAppts = isScreenshotFakeData ? 8 : 6;
  patients.forEach(patient => {
    const numAppointments = Math.floor(Math.random() * (maxAppts - minAppts + 1)) + minAppts;
    for (let i = 0; i < numAppointments; i++) {
      const appointmentDate = randomAppointmentDateTime(sixMonthsAgo, now);
      const duration = durations[Math.floor(Math.random() * durations.length)];
      const price = prices[Math.floor(Math.random() * prices.length)];
      const isPaid = Math.random() > 0.3;
      const paymentStatus = isPaid ? PaymentStatus.PAID : PaymentStatus.UNPAID;
      const paymentMethod = isPaid
        ? paymentMethods[Math.floor(Math.random() * paymentMethods.length)]
        : undefined;
      const paidAt = isPaid
        ? new Date(
            new Date(appointmentDate).getTime() + Math.random() * 7 * 24 * 60 * 60 * 1000
          ).toISOString()
        : undefined;

      billingSessions.push({
        id: billingSessions.length + 1,
        patientId: patient.id!,
        date: appointmentDate,
        duration,
        price,
        notes: Math.random() > 0.8 ? (isScreenshotFakeData ? 'Demo appointment note' : 'Séance productive') : undefined,
        paymentStatus,
        paymentMethod,
        paidAt,
        createdAt: appointmentDate,
      });
    }
  });

  function sessionLineTotal(session: BillingSession): number {
    const qty = session.quantity ?? 1;
    return session.price * qty;
  }

  function sessionDurationTotal(session: BillingSession): number {
    const qty = session.quantity ?? 1;
    return session.duration * qty;
  }

  function shufflePatients(source: readonly Patient[]): Patient[] {
    const copy = [...source];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = copy[i];
      const b = copy[j];
      if (a !== undefined && b !== undefined) {
        copy[i] = b;
        copy[j] = a;
      }
    }
    return copy;
  }

  const sessionsByPatient = new Map<number, BillingSession[]>();
  for (const s of billingSessions) {
    const list = sessionsByPatient.get(s.patientId) ?? [];
    list.push(s);
    sessionsByPatient.set(s.patientId, list);
  }
  for (const list of sessionsByPatient.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const targetInvoiceCount = isScreenshotFakeData ? 12 : 100;
  const targetQuoteCount = isScreenshotFakeData ? 8 : 55;

  const invoiceSeqByYear: Record<string, number> = {};
  const quoteSeqByYear: Record<string, number> = {};

  const nextInvoiceIdentifier = (year: string): string => {
    invoiceSeqByYear[year] = (invoiceSeqByYear[year] ?? 0) + 1;
    const n = invoiceSeqByYear[year];
    return `facture-${year}-${n.toString().padStart(3, '0')}`;
  };

  const nextQuoteIdentifier = (year: string): string => {
    quoteSeqByYear[year] = (quoteSeqByYear[year] ?? 0) + 1;
    const n = quoteSeqByYear[year];
    return `devis-${year}-${n.toString().padStart(3, '0')}`;
  };

  const invoices: Invoice[] = [];
  let invoiceRowId = 1;
  for (const patient of shufflePatients(patients)) {
    if (invoices.length >= targetInvoiceCount) {
      break;
    }
    const patientSessions = sessionsByPatient.get(patient.id!) ?? [];
    if (patientSessions.length < 1) {
      continue;
    }
    const spanMax = Math.min(4, patientSessions.length);
    const span = Math.floor(Math.random() * spanMax) + 1;
    const start = Math.floor(Math.random() * (patientSessions.length - span + 1));
    const chosen = patientSessions.slice(start, start + span);
    const totalAmount = chosen.reduce((sum, s) => sum + sessionLineTotal(s), 0);
    const totalDuration = chosen.reduce((sum, s) => sum + sessionDurationTotal(s), 0);
    const dates = chosen.map(s => s.date).sort((a, b) => a.localeCompare(b));
    const lastSessionDate = new Date(dates[dates.length - 1] ?? now);
    const createdAt = randomDate(lastSessionDate, now);
    const year = new Date(createdAt).getFullYear().toString();
    const isPaid = Math.random() > 0.35;
    invoices.push({
      id: invoiceRowId,
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      sessions: chosen.map(s => ({ ...s })),
      totalAmount,
      totalDuration,
      periodStart: dates[0],
      periodEnd: dates[dates.length - 1],
      createdAt,
      paymentStatus: isPaid ? PaymentStatus.PAID : PaymentStatus.UNPAID,
      paymentMethod: isPaid
        ? paymentMethods[Math.floor(Math.random() * paymentMethods.length)]
        : undefined,
      paidAt: isPaid ? randomDate(new Date(createdAt), now) : undefined,
      invoiceIdentifier: nextInvoiceIdentifier(year),
    });
    invoiceRowId += 1;
  }

  const quoteValidityOptions = [14, 30, 45, 60] as const;
  const quotePaymentConditions = isScreenshotFakeData
    ? ['Paiement à réception']
    : ['À réception', '30 jours fin de mois', 'En 2 fois sans frais'];

  const quotes: Quote[] = [];
  let quoteRowId = 1;
  for (const patient of shufflePatients(patients)) {
    if (quotes.length >= targetQuoteCount) {
      break;
    }
    const patientSessions = sessionsByPatient.get(patient.id!) ?? [];
    if (patientSessions.length < 1) {
      continue;
    }
    const spanMax = Math.min(3, patientSessions.length);
    const span = Math.floor(Math.random() * spanMax) + 1;
    const start = Math.floor(Math.random() * (patientSessions.length - span + 1));
    const chosen = patientSessions.slice(start, start + span);
    const totalAmount = chosen.reduce((sum, s) => sum + sessionLineTotal(s), 0);
    const totalDuration = chosen.reduce((sum, s) => sum + sessionDurationTotal(s), 0);
    const createdAt = randomDate(sixMonthsAgo, now);
    const year = new Date(createdAt).getFullYear().toString();
    quotes.push({
      id: quoteRowId,
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      sessions: chosen.map(s => ({ ...s })),
      totalAmount,
      totalDuration,
      createdAt,
      quoteValidityDays:
        quoteValidityOptions[Math.floor(Math.random() * quoteValidityOptions.length)],
      paymentConditions:
        quotePaymentConditions[Math.floor(Math.random() * quotePaymentConditions.length)],
      quoteIdentifier: nextQuoteIdentifier(year),
    });
    quoteRowId += 1;
  }

  const practitioner: Practitioner = isScreenshotFakeData
    ? {
        id: 1,
        name: 'Demo Practitioner',
        title: 'Therapist',
        address: '100 Demo Street',
        city: 'Demo City',
        postalCode: '00000',
        phone: '06 00 00 00 00',
        email: 'demo.practitioner@example.test',
        siret: '00000000000000',
        adeli: '00 000000 0',
        updatedAt: new Date().toISOString(),
      }
    : {
        id: 1,
        name: 'Sandie FOUCAULT',
        title: 'Psychologue Clinicienne',
        address: '61 Bis avenue Jean Jaurès',
        city: 'Nîmes',
        postalCode: '30900',
        phone: '06 99 99 09 19',
        email: 'sandiefoucault.psy@gmail.com',
        siret: '12345678901234',
        adeli: '78 932549 5',
        updatedAt: new Date().toISOString(),
      };

  const insPatient = db.prepare(
    `INSERT INTO patients (id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of patients) {
    insPatient.run(
      p.id,
      p.firstName,
      p.lastName,
      p.dateOfBirth ?? null,
      p.address ?? null,
      p.city ?? null,
      p.postalCode ?? null,
      p.phone ?? null,
      p.email ?? null,
      p.socialSecurityNumber ?? null,
      p.doctolibId ?? null,
      p.notes ?? null,
      p.createdAt ?? new Date().toISOString(),
      p.updatedAt ?? new Date().toISOString()
    );
  }

  const insSession = db.prepare(
    `INSERT INTO billing_sessions (id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of billingSessions) {
    insSession.run(
      s.id,
      s.patientId,
      s.date,
      s.duration,
      s.price,
      s.quantity ?? null,
      s.notes ?? null,
      s.paymentStatus ?? null,
      s.paymentMethod ?? null,
      s.paidAt ?? null,
      s.cancelled ? 1 : 0,
      s.createdAt ?? new Date().toISOString()
    );
  }

  db.prepare(
    `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    practitioner.name ?? null,
    practitioner.title ?? null,
    practitioner.address ?? null,
    practitioner.city ?? null,
    practitioner.postalCode ?? null,
    practitioner.phone ?? null,
    practitioner.email ?? null,
    practitioner.siret ?? null,
    practitioner.adeli ?? null,
    practitioner.signaturePath ?? null,
    practitioner.updatedAt ?? null
  );

  const insInvoice = db.prepare(
    `INSERT INTO invoices (id, patient_id, patient_name, manual_recipient, recipient_top_info_segments, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const inv of invoices) {
    insInvoice.run(
      inv.id,
      inv.patientId ?? null,
      inv.patientName ?? null,
      inv.manualRecipient ? JSON.stringify(inv.manualRecipient) : null,
      inv.recipientTopInfoSegments ? JSON.stringify(inv.recipientTopInfoSegments) : null,
      JSON.stringify(inv.sessions),
      inv.totalAmount,
      inv.totalDuration,
      inv.periodStart ?? null,
      inv.periodEnd ?? null,
      inv.createdAt,
      inv.savedPath ?? null,
      inv.paymentStatus ?? null,
      inv.paymentMethod ?? null,
      inv.paidAt ?? null,
      inv.invoiceIdentifier ?? null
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
    JSON.stringify(invoiceSeqByYear)
  );
  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
    'quoteCountersByYear',
    JSON.stringify(quoteSeqByYear)
  );

  const maxPatientId =
    (db.prepare('SELECT MAX(id) as m FROM patients').get() as { m: number }).m ?? 0;
  const maxSessionId =
    (db.prepare('SELECT MAX(id) as m FROM billing_sessions').get() as { m: number }).m ?? 0;
  const maxInvoiceId =
    (db.prepare('SELECT MAX(id) as m FROM invoices').get() as { m: number }).m ?? 0;
  const maxQuoteId =
    (db.prepare('SELECT MAX(id) as m FROM quotes').get() as { m: number }).m ?? 0;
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

  restrictSqliteDbFilePermissions(dbPath);
  db.close();

  console.log('✅ Database seeded successfully!');
  console.log(`   - ${patients.length} patients created`);
  console.log(`   - ${billingSessions.length} appointments created`);
  console.log(`   - ${invoices.length} invoices created`);
  console.log(`   - ${quotes.length} quotes created`);
  console.log(`   - Practitioner data added`);
  console.log(`   - Database: ${dbPath}`);
}

seedDatabase();
