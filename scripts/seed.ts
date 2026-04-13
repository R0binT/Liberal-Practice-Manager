import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';

import type { Patient, BillingSession, Practitioner } from '../apps/desktop/src/shared/types';
import { PaymentMethod, PaymentStatus } from '../apps/desktop/src/shared/types';
import { getDbPathForScripts, SCHEMA_SQL } from '../apps/desktop/src/main/services/data/schema';

function seedDatabase() {
  const isScreenshotFakeData = process.env.SCREENSHOT_FAKE_DATA === '1';
  const dbPath = getDbPathForScripts();
  const dir = path.dirname(dbPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);

  try {
    const row = db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number };
    if (row.c > 0) {
      console.log('⚠️  Database already contains data. Skipping seed.');
      console.log(`   To reseed, run: npm run wipe, then npm run seed`);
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
  const numPatients = 15;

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

  patients.forEach(patient => {
    const numAppointments = Math.floor(Math.random() * 6) + 3;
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

  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
    'invoiceCountersByYear',
    '{}'
  );
  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
    'quoteCountersByYear',
    '{}'
  );

  const maxPatientId =
    (db.prepare('SELECT MAX(id) as m FROM patients').get() as { m: number }).m ?? 0;
  const maxSessionId =
    (db.prepare('SELECT MAX(id) as m FROM billing_sessions').get() as { m: number }).m ?? 0;
  db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('patients', ?)").run(
    maxPatientId
  );
  db.prepare(
    "INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('billing_sessions', ?)"
  ).run(maxSessionId);

  db.close();

  console.log('✅ Database seeded successfully!');
  console.log(`   - ${patients.length} patients created`);
  console.log(`   - ${billingSessions.length} appointments created`);
  console.log(`   - Practitioner data added`);
  console.log(`   - Database: ${dbPath}`);
}

seedDatabase();
