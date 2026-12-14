import { PaymentMethod, PaymentStatus, type Patient } from '@practice-manager/shared';

import {
  detectCSVType,
  getDoctolibAppointmentImportCutoffDate,
  importAppointmentsFromCSV,
  importFromDoctolib,
  importPatientsFromCSV,
  isAppointmentDateInDoctolibImportWindow,
  validateCSVType,
} from '../doctolib';

const ada: Patient = {
  id: 7,
  firstName: 'Ada',
  lastName: 'Lovelace',
  doctolibId: '4195582167',
};
const alan: Patient = { id: 8, firstName: 'Alan', lastName: 'Turing' };
const grace: Patient = { id: 9, firstName: 'Grace', lastName: 'Hopper' };
const secondGrace: Patient = { id: 10, firstName: 'Grace', lastName: 'Hopper' };
const blank: Patient = { firstName: '   ', lastName: '   ' };
const lin = {
  id: 'not-a-number',
  firstName: 'Lin',
  lastName: 'Us',
} as unknown as Patient;

describe('doctolib import window', () => {
  const reference = new Date(2026, 3, 15, 12, 0, 0, 0);

  it('uses today when no reference date is passed', () => {
    expect(getDoctolibAppointmentImportCutoffDate().getDate()).toBe(1);
    expect(isAppointmentDateInDoctolibImportWindow('1990-01-01T00:00:00.000Z')).toBe(false);
  });

  it('starts at the first day of the same month one year earlier', () => {
    const cutoff = getDoctolibAppointmentImportCutoffDate(reference);
    expect(cutoff.getFullYear()).toBe(2025);
    expect(cutoff.getMonth()).toBe(3);
    expect(cutoff.getDate()).toBe(1);
    expect(isAppointmentDateInDoctolibImportWindow('2025-04-01T12:00:00', reference)).toBe(true);
    expect(isAppointmentDateInDoctolibImportWindow('2025-03-01T00:00:00', reference)).toBe(false);
    expect(isAppointmentDateInDoctolibImportWindow('not-a-date', reference)).toBe(false);
  });
});

describe('importPatientsFromCSV', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns nothing for an empty file or a header-only file', () => {
    expect(importPatientsFromCSV('')).toEqual([]);
    expect(importPatientsFromCSV('Prénom;Nom\n')).toEqual([]);
    expect(importPatientsFromCSV('Prénom;Nom\n;;\n')).toEqual([]);
  });

  it('reads a full Doctolib row and a row that only has a last name', () => {
    const csv = [
      'id;first_name;last_name;email;phone;birthdate;address;city;zipcode;social security',
      '42;Ada;Lovelace; ada@example.com ;0600000000;1990-04-15;1 rue;Paris;75001;123',
      ';Grace;Hopper; ; ;15/04/1991; ; ; ; ',
      '7;;Turing;;;April 15, 1992;;;;',
      '9;Mae;Jemison;;;xx/yy/zz;;;;',
      '10;Val;entina;;;1991/13/02;;;;',
      '11;Zoe;Quinn;;;abcd/ef/gh;;;;',
    ].join('\n');
    const patients = importPatientsFromCSV(csv);
    expect(patients.map(patient => `${patient.firstName} ${patient.lastName}`)).toEqual([
      'Ada Lovelace',
      'Grace Hopper',
      'Inconnu Turing',
      'Mae Jemison',
      'Val entina',
      'Zoe Quinn',
    ]);
    expect(patients[0]).toMatchObject({
      firstName: 'Ada',
      email: 'ada@example.com',
      phone: '0600000000',
      city: 'Paris',
      postalCode: '75001',
      doctolibId: '42',
      socialSecurityNumber: '123',
    });
    expect(patients[0]?.dateOfBirth).toBeDefined();
    expect(patients[1]?.email).toBeUndefined();
    expect(patients[1]?.dateOfBirth).toBeDefined();
    expect(patients[2]?.firstName).toBe('Inconnu');
    expect(patients[2]?.dateOfBirth).toBeDefined();
    expect(patients[3]?.dateOfBirth).toBeUndefined();
    expect(patients[4]?.dateOfBirth).toBeDefined();
    expect(patients[4]?.doctolibId).toBe('10');
    expect(patients[5]?.dateOfBirth).toBeUndefined();
  });

  it('accepts a comma-separated file', () => {
    const csv = 'first_name,last_name,birthdate\nAda,Lovelace,abcd/ef/gh\n';
    const patients = importPatientsFromCSV(csv);
    expect(patients).toHaveLength(1);
    expect(patients[0]?.dateOfBirth).toBeUndefined();
  });
});

describe('importAppointmentsFromCSV', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const header = [
    'Id',
    'Doctolib Patient ID',
    'Date de début',
    'Début',
    'Durée du RDV',
    'Prénom du patient',
    'Nom du patient',
    'Statut',
    'Honoraires total réglé',
    'Honoraires espèces',
    'Honoraires CB',
    'Honoraires chèques',
  ].join(';');

  it('returns an empty result when the file has no rows', () => {
    const actual = importAppointmentsFromCSV('', [ada]);
    expect(actual.appointments).toEqual([]);
    expect(actual.importedDoctolibAppointmentIds.size).toBe(0);
  });

  it('matches by Doctolib id or by either name order and records payment', () => {
    const csv = [
      header,
      '100;4195582167;15/04/2026;17h30;45 minutes;Wrong;Name;À venir;0;0;0;80,50',
      '101;;16/04/2026;9h;;Turing;Alan;; ; ;70;',
      ';;17/04/2026;10h00;0;Grace;Hopper;Annulé;;;;',
      ';;18/04/2026;11h00;;Grace;Hopper;absent excuse;;;;',
      ';;19/04/2026;12h00;;Lin;Us;canceled;;;;',
      ';;20/04/2026;; ;Ada;Lovelace;À venir;;;;',
      '102;;not-a-date;17h;;Ada;Lovelace;À venir;;;;',
      ';nope;21/04/2026;17h;;Nobody;Home;À venir;;;;',
      ';;22/04/2026;17h;;Ada;;À venir;;;;',
    ].join('\n');
    const actual = importAppointmentsFromCSV(csv, [ada, alan, grace, secondGrace, blank, lin]);
    expect(actual.skippedNoPatient).toBe(1);
    expect(actual.skippedInvalidRow).toBeGreaterThanOrEqual(3);
    expect(actual.importedDoctolibAppointmentIds.has('100')).toBe(true);
    expect(actual.importedDoctolibAppointmentIds.has('102')).toBe(false);
    const byId = actual.appointments.find(
      appointment => appointment.doctolibAppointmentId === '100'
    );
    expect(byId).toMatchObject({
      patientId: 7,
      duration: 45,
      price: 80.5,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      noShow: false,
      cancelled: false,
    });
    const reversed = actual.appointments.find(appointment => appointment.patientId === 8);
    expect(reversed).toMatchObject({ duration: 45, price: 70, paymentStatus: PaymentStatus.PAID });
    expect(reversed?.doctolibAppointmentId).toBe('101');
    const cancelled = actual.appointments.find(
      appointment => appointment.patientId === 9 && appointment.cancelled
    );
    expect(cancelled).toMatchObject({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      duration: 45,
      price: 60,
    });
    const noShow = actual.appointments.find(appointment => appointment.noShow);
    expect(noShow?.patientId).toBe(9);
    expect(
      actual.appointments.some(appointment => appointment.patientId === 9 && appointment.cancelled)
    ).toBe(true);
  });

  it('does not mark a cancelled, postponed, or missed visit as paid', () => {
    const csv = [
      header,
      '201;;15/04/2026;17h00;45;Ada;Lovelace;Annulation;;;;',
      '202;;16/04/2026;17h00;45;Ada;Lovelace;Absent;;;;',
      '203;;17/04/2026;17h00;45;Ada;Lovelace;Déplacé;;;;',
      '204;;18/04/2026;17h00;45;Ada;Lovelace;Reporté;;;;',
    ].join('\n');
    const actual = importAppointmentsFromCSV(csv, [ada]);
    expect(actual.appointments).toHaveLength(4);
    expect(actual.appointments.map(appointment => appointment.paymentStatus)).toEqual([
      PaymentStatus.UNPAID,
      PaymentStatus.UNPAID,
      PaymentStatus.UNPAID,
      PaymentStatus.UNPAID,
    ]);
    expect(actual.appointments.map(appointment => appointment.cancelled)).toEqual([
      true,
      false,
      true,
      true,
    ]);
    expect(actual.appointments.map(appointment => appointment.noShow)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });

  it('uses default duration and price when those columns are absent', () => {
    const csv = ['Date', 'Prénom', 'Nom', '100;15/04/2026;Ada;Lovelace'].join('\n');
    const comma = 'Date,Prénom,Nom\n15/04/2026,Ada,Lovelace';
    const actual = importAppointmentsFromCSV(comma, [ada]);
    expect(actual.appointments[0]).toMatchObject({ duration: 45, price: 60 });
    expect(importAppointmentsFromCSV(csv, [ada]).appointments).toEqual([]);
  });
});

describe('importFromDoctolib', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('imports patients and leaves appointments unmatched when they have no id yet', () => {
    const actual = importFromDoctolib(
      'Prénom;Nom\nAda;Lovelace',
      'Date de début;Prénom du patient;Nom du patient\n15/04/2026;Ada;Lovelace'
    );
    expect(actual.patients).toHaveLength(1);
    expect(actual.appointments).toEqual([]);
  });
});

describe('detectCSVType', () => {
  it('reports an empty file and a file with no known columns', () => {
    expect(detectCSVType('')).toMatchObject({ type: 'unknown', confidence: 'low' });
    expect(detectCSVType('   \n').reasons[0]).toContain('vide');
    const shortFile = detectCSVType('alpha,bravo');
    expect(shortFile.reasons[1]).not.toContain('...');
    const longFile = detectCSVType('alpha,bravo,charlie,delta,echo,foxtrot');
    expect(longFile.type).toBe('unknown');
    expect(longFile.reasons[1]).toContain('...');
  });

  it('scores patient files, appointment files, and ties', () => {
    const patients = detectCSVType('Date de naissance;Adresse;Ville;Code postal;Statut\n1;2;3;4;5');
    expect(patients).toMatchObject({ type: 'patients', confidence: 'high' });
    expect(patients.reasons.join(' ')).toContain('rendez-vous');
    const medium = detectCSVType('Ville\nParis');
    expect(medium).toMatchObject({ type: 'patients', confidence: 'medium' });
    const appointments = detectCSVType(
      'Date de début;Durée du RDV;Statut;Honoraires total réglé;Ville\n1;2;3;4;5'
    );
    expect(appointments).toMatchObject({ type: 'appointments', confidence: 'high' });
    expect(appointments.reasons.join(' ')).toContain('patients');
    const appointmentsOnly = detectCSVType('Début;Statut\n17h;À venir');
    expect(appointmentsOnly.type).toBe('appointments');
    expect(appointmentsOnly.reasons.join(' ')).not.toContain('Attention');
    const tie = detectCSVType('Ville;Statut\nParis;À venir');
    expect(tie).toMatchObject({ type: 'unknown', confidence: 'low' });
    const duplicate = detectCSVType('Ville;Ville\nParis;Lyon');
    expect(duplicate.reasons[1]).toBe('Colonnes patients: ville');
  });
});

describe('remaining doctolib parser branches', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('skips nameless rows and blank or unparseable birth dates', () => {
    const csv = [
      'id;first_name;last_name;birthdate',
      '42;;;',
      '9;Mae;Jemison;',
      '8;Lin;;notadate',
    ].join('\n');
    const patients = importPatientsFromCSV(csv);
    expect(patients.map(patient => patient.firstName)).toEqual(['Mae', 'Lin']);
    expect(patients[0]?.dateOfBirth).toBeUndefined();
    expect(patients[1]?.dateOfBirth).toBeUndefined();
    const lastNameOnly = importPatientsFromCSV('last_name\nLovelace');
    expect(lastNameOnly[0]?.firstName).toBe('Inconnu');
    expect(lastNameOnly[0]?.doctolibId).toBeUndefined();
    const noNameColumns = importPatientsFromCSV('notes\nhello');
    expect(noNameColumns).toEqual([]);
  });

  it('still lists appointments when name or price columns are incomplete', () => {
    const missingDate = importAppointmentsFromCSV(
      'Prénom du patient;Nom du patient\nAda;Lovelace',
      [ada]
    );
    expect(missingDate.appointments).toEqual([]);
    const blankFirstName = importAppointmentsFromCSV(
      'Date de début;Prénom du patient;Nom du patient\n15/04/2026;;Lovelace',
      [ada]
    );
    expect(blankFirstName.skippedInvalidRow).toBe(1);
    const incomplete = importAppointmentsFromCSV(
      [
        'Date de début;Heure de début;Prénom du patient;Nom du patient;Durée du RDV;Honoraires total réglé',
        '15/04/2026;10h00;Ada;Lovelace;abc;EUR',
      ].join('\n'),
      [
        ada,
        { id: 11, lastName: 'Lovelace' } as unknown as Patient,
        { id: 12, firstName: 'Only' } as unknown as Patient,
      ]
    );
    expect(incomplete.appointments[0]).toMatchObject({ duration: 45, price: 60 });
  });

  it('drops a calendar value the clock cannot represent', () => {
    const originalGetTime = Date.prototype.getTime;
    Date.prototype.getTime = () => Number.NaN;
    try {
      const patients = importPatientsFromCSV(
        'id;first_name;last_name;birthdate\n1;Ada;Lovelace;1990-04-15'
      );
      expect(patients[0]?.dateOfBirth).toBeUndefined();
      const appointments = importAppointmentsFromCSV(
        'Date de début;Heure de début;Prénom du patient;Nom du patient\n15/04/2026;10h00;Ada;Lovelace',
        [ada]
      );
      expect(appointments.appointments).toEqual([]);
    } finally {
      Date.prototype.getTime = originalGetTime;
    }
  });
});

describe('validateCSVType', () => {
  it('accepts a matching file and rejects an unknown or swapped file', () => {
    const patients = validateCSVType('Date de naissance;Adresse;Ville\n1;2;3', 'patients');
    expect(patients.isValid).toBe(true);
    expect(patients.message).toContain('patients');
    expect(patients.warnings).toEqual([]);
    const appointments = validateCSVType(
      'Date de début;Durée du RDV;Statut\n1;2;3',
      'appointments'
    );
    expect(appointments.isValid).toBe(true);
    expect(appointments.message).toContain('rendez-vous');
    const swapped = validateCSVType('Date de début;Durée du RDV;Statut\n1;2;3', 'patients');
    expect(swapped.isValid).toBe(false);
    expect(swapped.message).toContain('rendez-vous');
    const swappedBack = validateCSVType('Date de naissance;Adresse;Ville\n1;2;3', 'appointments');
    expect(swappedBack.message).toContain('patients');
    const unknown = validateCSVType('alpha,beta', 'appointments');
    expect(unknown.isValid).toBe(false);
    expect(unknown.warnings.length).toBeGreaterThan(0);
  });
});
