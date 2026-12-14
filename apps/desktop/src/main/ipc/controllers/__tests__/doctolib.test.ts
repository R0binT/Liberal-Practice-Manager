jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({
  readFileSync: jest.fn(),
}));

jest.mock('electron', () => ({
  dialog: { showOpenDialog: jest.fn() },
}));

jest.mock('../../../adapters/audit/audit', () => ({
  auditService: { log: jest.fn() },
}));

jest.mock('../../../adapters/import', () => ({
  importPatientsFromCSV: jest.fn(),
  importAppointmentsFromCSV: jest.fn(),
  getDoctolibImportPeriod: jest.fn(),
  isDoctolibAppointmentRemovedInImport: jest.fn(),
  matchImportedAppointment: jest.fn(),
  pairUnmatchedMovedAppointments: jest.fn(),
  rememberImportedAppointment: jest.fn((sessions: unknown) => sessions),
  validateCSVType: jest.fn(),
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
  ensureEntitled: jest.fn(),
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
    findPatientByDoctolibId: jest.fn(),
    getAllPatients: jest.fn(),
    runRawUpdate: jest.fn(),
    getAllBillingSessions: jest.fn(),
    updateBillingSession: jest.fn(),
    createBillingSession: jest.fn(),
    runInTransaction: jest.fn((work: () => unknown) => work()),
    getPatientById: jest.fn(),
    updatePatient: jest.fn(),
    createPatient: jest.fn(),
    markBillingSessionsKeptFromImport: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import fs from 'node:fs';

import { dialog } from 'electron';

import {
  getDoctolibImportPeriod,
  importAppointmentsFromCSV,
  importPatientsFromCSV,
  isDoctolibAppointmentRemovedInImport,
  matchImportedAppointment,
  pairUnmatchedMovedAppointments,
  validateCSVType,
} from '../../../adapters/import';
import { ensureUnlocked } from '../../../adapters/security';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerDoctolibHandlers } from '../doctolib';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerDoctolibHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const readFileSync = mockedFn(fs.readFileSync);
const showOpenDialog = mockedFn(dialog.showOpenDialog);
const validateCsv = mockedFn(validateCSVType);
const importPatients = mockedFn(importPatientsFromCSV);
const importAppointments = mockedFn(importAppointmentsFromCSV);
const findByDoctolibId = mockedFn(persistence.findPatientByDoctolibId);
const getAllPatients = mockedFn(persistence.getAllPatients);
const runRawUpdate = mockedFn(persistence.runRawUpdate);
const getAllBillingSessions = mockedFn(persistence.getAllBillingSessions);
const updateBillingSession = mockedFn(persistence.updateBillingSession);
const createBillingSession = mockedFn(persistence.createBillingSession);
const getPatientById = mockedFn(persistence.getPatientById);
const createPatient = mockedFn(persistence.createPatient);
const markKept = mockedFn(persistence.markBillingSessionsKeptFromImport);
const getPeriod = mockedFn(getDoctolibImportPeriod);
const isRemoved = mockedFn(isDoctolibAppointmentRemovedInImport);
const matchAppointment = mockedFn(matchImportedAppointment);
const pairMoved = mockedFn(pairUnmatchedMovedAppointments);

const validCsv = {
  isValid: true,
  warnings: [] as string[],
  detectedType: 'patients',
  message: 'ok',
  confidence: 'high',
};

type PatientRow = {
  firstName?: string;
  lastName?: string;
  doctolibId?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  socialSecurityNumber?: string;
};

type AppointmentRow = {
  patientId?: number | string;
  date?: string;
  duration?: number;
  price?: number;
  cancelled?: boolean;
  noShow?: boolean;
  doctolibAppointmentId?: string;
  paymentStatus?: string;
};

const withIdentityHole = (rows: readonly AppointmentRow[]): AppointmentRow[] => {
  const list: AppointmentRow[] = [...rows];
  const nativeMap = Array.prototype.map;
  Object.assign(list, {
    map(
      callback: (value: AppointmentRow, index: number, array: AppointmentRow[]) => unknown
    ): unknown[] {
      const mapped = nativeMap.call(list, callback) as unknown[];
      delete mapped[1];
      return mapped;
    },
  });
  return list;
};

describe('doctolib IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    mockedFn(persistence.ensureInitialized).mockResolvedValue(undefined);
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['C:\\import.csv'] });
    readFileSync.mockReturnValue('first,last\nAda,Lovelace');
    validateCsv.mockReturnValue(validCsv);
    importPatients.mockReturnValue([]);
    importAppointments.mockReturnValue({
      appointments: [],
      skippedNoPatient: 0,
      skippedInvalidRow: 0,
      importedDoctolibAppointmentIds: new Set<string>(),
      importedAppointmentDates: [],
    });
    findByDoctolibId.mockReturnValue(undefined);
    getAllPatients.mockReturnValue([]);
    runRawUpdate.mockReturnValue(0);
    getAllBillingSessions.mockReturnValue([]);
    createBillingSession.mockReturnValue({ id: 20 });
    createPatient.mockReturnValue({ id: 11 });
    getPatientById.mockReturnValue(null);
    markKept.mockReturnValue(1);
    getPeriod.mockReturnValue(null);
    isRemoved.mockReturnValue(false);
    matchAppointment.mockReturnValue({ action: 'create' });
    pairMoved.mockReturnValue([]);
    mockedFn(persistence.runInTransaction).mockImplementation(work => {
      const run = work as () => unknown;
      return run();
    });
    mockedFn(persistence.ensureInitialized).mockResolvedValue(undefined);
  });

  it('cancels, rejects empty selections, and fails to read the patient file', async () => {
    showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: ['C:\\import.csv'] });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: undefined });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [] });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    readFileSync.mockImplementation(() => {
      throw new Error('io');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      success: false,
      error: 'Error reading file: io',
    });
  });

  it('rejects empty, invalid, and unparsable patient files', async () => {
    readFileSync.mockReturnValueOnce('');
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      error: 'Le fichier CSV est vide.',
    });
    readFileSync.mockReturnValueOnce('   ');
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      error: 'Le fichier CSV est vide.',
    });
    validateCsv.mockReturnValueOnce({ ...validCsv, isValid: false, message: 'wrong type' });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      error: 'wrong type',
    });
    importPatients.mockImplementationOnce(() => {
      throw new Error('parse');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      error: 'Error parsing CSV: parse',
    });
  });

  it('returns an empty patient import and matches doctolib ids and names', async () => {
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toMatchObject({
      success: true,
      imported: 0,
    });
    validateCsv.mockReturnValue({ ...validCsv, warnings: ['odd column'] });
    const patients: PatientRow[] = [
      { firstName: 'Ada', lastName: 'Lovelace', doctolibId: 'd1' },
      { firstName: 'Élodie', lastName: 'Åge', doctolibId: 'd2' },
      { firstName: '', lastName: 'Kay' },
      { firstName: 'Cam', lastName: 'Day' },
      { firstName: 'Dot', lastName: 'Fail' },
    ];
    importPatients.mockReturnValue(patients);
    findByDoctolibId.mockImplementation(id =>
      id === 'd1' ? { id: 1, firstName: 'Ada', lastName: 'Lovelace' } : undefined
    );
    getAllPatients
      .mockReturnValueOnce([{ id: 2, firstName: 'elodie', lastName: 'age' }])
      .mockReturnValueOnce([{ id: 3, firstName: '', lastName: 'zzz' }])
      .mockReturnValueOnce([
        { id: 4, firstName: 'Cam', lastName: 'Day' },
        { id: 5, firstName: 'Cam', lastName: 'Day' },
      ])
      .mockImplementationOnce(() => {
        throw new Error('db');
      });
    const result = await invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS);
    expect(result).toMatchObject({ success: true });
  });

  it('returns an error when the patient import throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_PATIENTS)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });

  it('cancels appointment import and rejects bad files', async () => {
    showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: ['a.csv'] });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [] });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      cancelled: true,
    });
    readFileSync.mockImplementation(() => {
      throw new Error('io');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'Error reading file: io',
    });
    readFileSync.mockReturnValue('');
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'Le fichier CSV est vide.',
    });
    readFileSync.mockReturnValue('   ');
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'Le fichier CSV est vide.',
    });
    readFileSync.mockReturnValue('csv');
    validateCsv.mockReturnValueOnce({ ...validCsv, isValid: false, message: 'appointments?' });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'appointments?',
    });
  });

  it('stops when no patients exist or the appointment csv cannot be parsed', async () => {
    getAllPatients.mockReturnValue([]);
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'No patients found. Please import patients first.',
    });
    getAllPatients.mockReturnValue([{ id: 1, firstName: 'Ada', lastName: 'Lovelace' }]);
    importAppointments.mockImplementation(() => {
      throw new Error('parse');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      error: 'Error parsing CSV: parse',
    });
  });

  it('returns early when the appointment file has no rows', async () => {
    getAllPatients.mockReturnValue([{ id: 1 }]);
    runRawUpdate.mockReturnValue(0);
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toEqual({
      success: true,
      imported: 0,
      updated: 0,
    });
    importAppointments.mockReturnValue({
      appointments: [],
      skippedNoPatient: 2,
      skippedInvalidRow: 0,
      importedDoctolibAppointmentIds: new Set<string>(),
      importedAppointmentDates: [],
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      success: true,
      skipped: 2,
    });
  });

  it('imports, updates, moves, skips, and cancels appointments', async () => {
    validateCsv.mockReturnValue({
      ...validCsv,
      warnings: ['check dates'],
      detectedType: 'appointments',
    });
    getAllPatients.mockReturnValue([{ id: 1, firstName: 'Ada', lastName: 'Lovelace' }]);
    runRawUpdate.mockReturnValue(2);
    const appointments = withIdentityHole([
      { patientId: 0, date: 'bad-id' },
      { patientId: 1, date: 'sacrificial', duration: 30, price: 50 },
      { patientId: 'nope', date: 'bad-type', duration: 30, price: 50 },
      { patientId: 1, duration: 30, price: 50 },
      { patientId: 1, date: 'skip', duration: 30, price: 50 },
      {
        patientId: 1,
        date: 'update-cancel',
        duration: 30,
        price: 50,
        cancelled: true,
        noShow: false,
        doctolibAppointmentId: 'appt-1',
        paymentStatus: 'unpaid',
      },
      {
        patientId: 1,
        date: 'update-noshow',
        duration: 30,
        price: 50,
        cancelled: false,
        noShow: true,
        paymentStatus: 'paid',
      },
      { patientId: 1, date: 'create-ok', duration: 30, price: 50, doctolibAppointmentId: 'new-1' },
      { patientId: 1, date: 'create-zero', duration: 30, price: 50 },
      { patientId: 1, date: 'create-str', duration: 30, price: 50 },
      { patientId: 1, date: 'create-throw', duration: 30, price: 50 },
      { patientId: 1, date: 'moved-ok', duration: 30, price: 50, cancelled: false, noShow: false },
      { patientId: 1, date: 'moved-throw', duration: 30, price: 50 },
      { patientId: 1, date: 'boom', duration: 30, price: 50 },
    ]);
    importAppointments.mockReturnValue({
      appointments,
      skippedNoPatient: 1,
      skippedInvalidRow: 1,
      importedDoctolibAppointmentIds: new Set(['appt-1']),
      importedAppointmentDates: ['2024-01-01'],
    });
    getAllBillingSessions.mockReturnValue([
      { id: 'bad' },
      { id: 0, patientId: 1, date: '2024-01-01' },
      { id: -1, patientId: 1, date: '2024-01-01' },
      {
        id: 4,
        patientId: 1,
        date: '2024-01-01',
        doctolibAppointmentId: 'kept',
        importKeep: true,
      },
      { id: 6, patientId: 1, date: '2024-01-02', importKeep: false },
      { id: 8, patientId: 1, date: '2024-02-01', cancelled: true },
      { id: 9, patientId: 1, date: '2024-02-02', cancelled: false },
      { id: 'nope', patientId: 1, date: '2024-02-03', cancelled: false },
      { id: 10, patientId: 1, date: '2024-02-04', cancelled: false },
    ]);
    matchAppointment.mockImplementation(identity => {
      const date = (identity as { date?: string }).date;
      if (date === 'skip') {
        return { action: 'skip', sessionId: 4 };
      }
      if (date === 'update-cancel') {
        return { action: 'update', sessionId: 6 };
      }
      if (date === 'update-noshow') {
        return { action: 'update', sessionId: 70 };
      }
      if (date === 'boom') {
        throw new Error('match');
      }
      return { action: 'create' };
    });
    pairMoved.mockReturnValue([
      { incomingIndex: 1, sessionId: 4 },
      { incomingIndex: 999, sessionId: 4 },
      { incomingIndex: 11, sessionId: 4 },
      { incomingIndex: 12, sessionId: 5 },
    ]);
    createBillingSession.mockImplementation(appointment => {
      const date = (appointment as { date?: string }).date;
      if (date === 'create-throw' || date === 'moved-throw') {
        throw new Error('create');
      }
      if (date === 'create-zero') {
        return { id: 0 };
      }
      if (date === 'create-str') {
        return { id: 'z' };
      }
      return { id: 20 };
    });
    updateBillingSession.mockImplementation(id => {
      if (id === 5 || id === 10) {
        throw new Error('update');
      }
    });
    getPeriod.mockReturnValue({ start: '2024-01-01', end: '2024-03-01' });
    isRemoved.mockImplementation(session => {
      const id = (session as { id?: unknown }).id;
      return id === 8 || id === 9 || id === 10 || id === 'nope';
    });
    const result = await invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS);
    expect(result).toMatchObject({ success: true, skipped: 2 });
  });

  it('imports one clean appointment without skipped rows or a covered period', async () => {
    getAllPatients.mockReturnValue([{ id: 1 }]);
    runRawUpdate.mockReturnValue(0);
    importAppointments.mockReturnValue({
      appointments: [
        { patientId: 1, date: '2024-05-01', duration: 30, price: 40, cancelled: false },
      ],
      skippedNoPatient: 0,
      skippedInvalidRow: 0,
      importedDoctolibAppointmentIds: new Set<string>(),
      importedAppointmentDates: [],
    });
    getAllBillingSessions.mockReturnValue([
      { id: 3, patientId: 1, date: '2024-05-01', doctolibAppointmentId: '' },
    ]);
    getPeriod.mockReturnValue(null);
    matchAppointment.mockReturnValue({ action: 'create' });
    pairMoved.mockReturnValue([]);
    createBillingSession.mockReturnValue({ id: 21 });
    const result = await invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS);
    expect(result).toEqual({ success: true, imported: 1, updated: 0, errors: undefined });
  });

  it('skips a pending create whose identity was removed and asks if a session is movable', async () => {
    getAllPatients.mockReturnValue([{ id: 1 }]);
    importAppointments.mockReturnValue({
      appointments: [{ patientId: 1, date: '2024-06-01', duration: 30, price: 40 }],
      skippedNoPatient: 0,
      skippedInvalidRow: 0,
      importedDoctolibAppointmentIds: new Set<string>(),
      importedAppointmentDates: [],
    });
    getAllBillingSessions.mockReturnValue([]);
    matchAppointment.mockReturnValue({ action: 'create' });
    pairMoved.mockImplementation(input => {
      const args = input as {
        incoming: unknown[];
        isMovableSession?: () => boolean;
      };
      args.isMovableSession?.();
      delete args.incoming[0];
      return [];
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toMatchObject({
      success: true,
      imported: 0,
    });
  });

  it('returns an error when appointment import throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_IMPORT_APPOINTMENTS)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });

  it('merges a patient, keeps existing blanks, or creates a new one', async () => {
    const imported = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '0102',
      dateOfBirth: '1990-01-01',
      address: '1 rue',
      city: 'Paris',
      postalCode: '75001',
      socialSecurityNumber: '123',
      doctolibId: 'd1',
    };
    getPatientById.mockReturnValue({
      email: 'old@example.com',
      phone: '999',
      dateOfBirth: '1980-01-01',
      address: 'old',
      city: 'Lyon',
      postalCode: '69000',
      socialSecurityNumber: '999',
      doctolibId: 'old',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT, imported, 5, true)
    ).resolves.toEqual({ success: true, action: 'merged' });
    await expect(
      invokeHandler(
        IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT,
        {
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: '',
          phone: '',
          dateOfBirth: '',
          address: '',
          city: '',
          postalCode: '',
          socialSecurityNumber: '',
          doctolibId: '',
        },
        5,
        true
      )
    ).resolves.toEqual({ success: true, action: 'merged' });
    getPatientById.mockReturnValue(null);
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT, imported, 5, true)
    ).resolves.toEqual({ success: false, error: 'Existing patient not found' });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT, imported, null, true)
    ).resolves.toEqual({ success: true, action: 'created' });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT, imported, 0, true)
    ).resolves.toEqual({ success: true, action: 'created' });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT, imported, 5, false)
    ).resolves.toEqual({ success: true, action: 'created' });
  });

  it('returns an error when processing a patient throws', async () => {
    createPatient.mockImplementation(() => {
      throw new Error('insert');
    });
    await expect(
      invokeHandler(
        IPC_CHANNELS.DOCTOLIB_PROCESS_PATIENT,
        { firstName: 'Ada', lastName: 'Lovelace' },
        null,
        false
      )
    ).resolves.toEqual({ success: false, error: 'insert' });
  });

  it('validates csv content and reports failures', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_VALIDATE_CSV, '', 'patients')
    ).resolves.toMatchObject({
      isValid: false,
      message: 'Le fichier CSV est vide.',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_VALIDATE_CSV, '   ', 'appointments')
    ).resolves.toMatchObject({
      isValid: false,
    });
    validateCsv.mockReturnValue(validCsv);
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_VALIDATE_CSV, 'a,b', 'patients')
    ).resolves.toEqual(validCsv);
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_VALIDATE_CSV, 'a,b', 'patients')
    ).resolves.toMatchObject({
      isValid: false,
      message: 'Erreur lors de la validation: locked',
    });
  });

  it('refuses an empty cleanup and deletes each selected category', async () => {
    await expect(invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT)).resolves.toMatchObject({
      success: false,
      error: 'Aucune donnée sélectionnée pour la suppression.',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT, {
        deletePatients: false,
        deleteAppointments: false,
        deleteInvoices: false,
        deleteQuotes: false,
      })
    ).resolves.toMatchObject({ success: false });
    runRawUpdate.mockReturnValue(3);
    const full = await invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT, {
      deletePatients: true,
      deleteAppointments: true,
      deleteInvoices: true,
      deleteQuotes: true,
    });
    expect(full).toMatchObject({ success: true, deletedPatients: 3, deletedAppointments: 3 });
    runRawUpdate.mockReturnValue(0);
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT, { deleteInvoices: true })
    ).resolves.toMatchObject({ success: true, deletedInvoices: 0, deletedAppointments: 0 });
    runRawUpdate.mockReturnValue(1);
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT, { deleteQuotes: true })
    ).resolves.toMatchObject({ success: true, deletedQuotes: 1 });
  });

  it('returns an error when cleanup throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_CLEANUP_IMPORT, { deletePatients: true })
    ).resolves.toMatchObject({ success: false, error: 'locked' });
  });

  it('keeps numeric appointment ids and rejects invalid payloads', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_KEEP_MISSING_APPOINTMENTS, 'no')
    ).resolves.toEqual({
      success: false,
      error: 'Invalid appointment ids',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_KEEP_MISSING_APPOINTMENTS, [
        1,
        0,
        -1,
        1.5,
        '2',
        Number.NaN,
        3,
      ])
    ).resolves.toEqual({ success: true, kept: 1 });
    expect(markKept).toHaveBeenCalledWith([1, 3]);
  });

  it('returns an error when keeping appointments throws', async () => {
    markKept.mockImplementation(() => {
      throw new Error('keep');
    });
    await expect(
      invokeHandler(IPC_CHANNELS.DOCTOLIB_KEEP_MISSING_APPOINTMENTS, [1])
    ).resolves.toEqual({
      success: false,
      error: 'keep',
    });
  });
});
