jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../composition/patient-use-cases-instance', () => ({
  patientUseCases: {
    listPatientsPage: jest.fn(),
    getPatientById: jest.fn(),
    createPatient: jest.fn(),
    updatePatient: jest.fn(),
    deletePatientGdprCompliant: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { ensureUnlocked } from '../../../adapters/security';
import { patientUseCases } from '../../../composition/patient-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerPatientHandlers } from '../patients';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerPatientHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const listPatientsPage = mockedFn(patientUseCases.listPatientsPage);
const getPatientById = mockedFn(patientUseCases.getPatientById);
const createPatient = mockedFn(patientUseCases.createPatient);
const updatePatient = mockedFn(patientUseCases.updatePatient);
const deletePatient = mockedFn(patientUseCases.deletePatientGdprCompliant);

describe('patient IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    listPatientsPage.mockReturnValue({ items: [], total: 0 });
    getPatientById.mockReturnValue({ id: 4 });
    createPatient.mockReturnValue({ id: 5 });
    updatePatient.mockReturnValue({ id: 4 });
    deletePatient.mockReturnValue({ success: true });
  });

  it('lists a page with a valid query', async () => {
    await invokeHandler(IPC_CHANNELS.PATIENTS_LIST_PAGE, {
      searchQuery: 'ada',
      sortBy: 'date-asc',
      page: 2,
      pageSize: 10,
    });
    expect(listPatientsPage).toHaveBeenCalledWith({
      searchQuery: 'ada',
      sortBy: 'date-asc',
      page: 2,
      pageSize: 10,
    });
  });

  it('falls back when the list query is incomplete or non-finite', async () => {
    await invokeHandler(IPC_CHANNELS.PATIENTS_LIST_PAGE, {
      searchQuery: 12,
      sortBy: 'nope',
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    await invokeHandler(IPC_CHANNELS.PATIENTS_LIST_PAGE, {
      page: '1',
      pageSize: false,
      sortBy: 'lastname-desc',
    });
    expect(listPatientsPage).toHaveBeenLastCalledWith({
      searchQuery: '',
      sortBy: 'lastname-desc',
      page: 0,
      pageSize: 50,
    });
  });

  it('rethrows when listing patients fails', async () => {
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_LIST_PAGE, null)).rejects.toThrow();
  });

  it('gets, creates, updates, and deletes a patient', async () => {
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_GET_BY_ID, 4)).resolves.toEqual({ id: 4 });
    await expect(
      invokeHandler(IPC_CHANNELS.PATIENTS_CREATE, { lastName: 'Lovelace' })
    ).resolves.toEqual({
      id: 5,
    });
    await expect(
      invokeHandler(IPC_CHANNELS.PATIENTS_UPDATE, 4, { lastName: 'Byron' })
    ).resolves.toEqual({ id: 4 });
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_DELETE, 4)).resolves.toEqual({
      success: true,
    });
  });

  it('rethrows query and command failures', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_GET_BY_ID, 4)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_CREATE, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_UPDATE, 4, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.PATIENTS_DELETE, 4)).rejects.toThrow('locked');
  });
});
