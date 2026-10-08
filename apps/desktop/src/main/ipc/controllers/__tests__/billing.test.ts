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

jest.mock('../../../composition/billing-use-cases-instance', () => ({
  billingUseCases: {
    createBillingSession: jest.fn(),
    getBillingSessionById: jest.fn(),
    getBillingSessionsByPatient: jest.fn(),
    listBillingSessionsPage: jest.fn(),
    listMonthlyRevenuePage: jest.fn(),
    updateBillingSession: jest.fn(),
    deleteBillingSession: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: { ensureInitialized: jest.fn() },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { ensureUnlocked } from '../../../adapters/security';
import { billingUseCases } from '../../../composition/billing-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerBillingHandlers } from '../billing';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerBillingHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const createBillingSession = mockedFn(billingUseCases.createBillingSession);
const getBillingSessionById = mockedFn(billingUseCases.getBillingSessionById);
const getBillingSessionsByPatient = mockedFn(billingUseCases.getBillingSessionsByPatient);
const listBillingSessionsPage = mockedFn(billingUseCases.listBillingSessionsPage);
const listMonthlyRevenuePage = mockedFn(billingUseCases.listMonthlyRevenuePage);
const updateBillingSession = mockedFn(billingUseCases.updateBillingSession);
const deleteBillingSession = mockedFn(billingUseCases.deleteBillingSession);

describe('billing IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    createBillingSession.mockReturnValue({ id: 1 });
    getBillingSessionById.mockReturnValue({ id: 2 });
    getBillingSessionsByPatient.mockReturnValue([{ id: 3 }]);
    listBillingSessionsPage.mockReturnValue({ items: [] });
    listMonthlyRevenuePage.mockReturnValue({ items: [] });
    updateBillingSession.mockReturnValue({ id: 2 });
    deleteBillingSession.mockReturnValue({ success: true });
  });

  it('creates, reads, updates, and deletes billing sessions', async () => {
    await expect(invokeHandler(IPC_CHANNELS.BILLING_CREATE, { patientId: 7 })).resolves.toEqual({
      id: 1,
    });
    await expect(invokeHandler(IPC_CHANNELS.BILLING_GET_BY_ID, 2)).resolves.toEqual({ id: 2 });
    await expect(invokeHandler(IPC_CHANNELS.BILLING_GET_BY_PATIENT, 7)).resolves.toEqual([
      { id: 3 },
    ]);
    await expect(invokeHandler(IPC_CHANNELS.BILLING_UPDATE, 2, { price: 60 })).resolves.toEqual({
      id: 2,
    });
    await expect(invokeHandler(IPC_CHANNELS.BILLING_DELETE, 2)).resolves.toEqual({ success: true });
  });

  it('normalizes a billing page query, including a fractional patient id', async () => {
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_PAGE, {
      patientId: 2.9,
      patientNameQuery: 'ada',
      dateFrom: '2024-01-01',
      dateTo: '2024-01-31',
      page: 1,
      pageSize: 5,
    });
    expect(listBillingSessionsPage).toHaveBeenCalledWith({
      patientId: 2,
      patientNameQuery: 'ada',
      dateFrom: '2024-01-01',
      dateTo: '2024-01-31',
      page: 1,
      pageSize: 5,
    });
  });

  it('drops invalid billing page filters', async () => {
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_PAGE, {
      patientId: 'x',
      patientNameQuery: 1,
      dateFrom: 1,
      dateTo: 1,
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_PAGE, {
      patientId: 0,
      page: '1',
      pageSize: false,
    });
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_PAGE, { patientId: Number.POSITIVE_INFINITY });
    expect(listBillingSessionsPage).toHaveBeenLastCalledWith({
      patientNameQuery: '',
      dateFrom: '',
      dateTo: '',
      page: 0,
      pageSize: 25,
    });
  });

  it('normalizes a monthly revenue query and treats a blank month as unset', async () => {
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, {
      patientNameQuery: 'ada',
      monthFilterKey: '2024-01',
      page: 3,
      pageSize: 8,
    });
    expect(listMonthlyRevenuePage).toHaveBeenCalledWith({
      patientNameQuery: 'ada',
      monthFilterKey: '2024-01',
      page: 3,
      pageSize: 8,
    });
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, {
      patientNameQuery: 1,
      monthFilterKey: '',
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    await invokeHandler(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, {
      page: '0',
      pageSize: false,
      monthFilterKey: 4,
    });
    expect(listMonthlyRevenuePage).toHaveBeenLastCalledWith({
      patientNameQuery: '',
      monthFilterKey: '',
      page: 0,
      pageSize: 25,
    });
  });

  it('rethrows billing failures', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.BILLING_CREATE, { patientId: 1 })).rejects.toThrow(
      'locked'
    );
    await expect(invokeHandler(IPC_CHANNELS.BILLING_GET_BY_ID, 1)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.BILLING_GET_BY_PATIENT, 1)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.BILLING_LIST_PAGE, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, {})).rejects.toThrow(
      'locked'
    );
    await expect(invokeHandler(IPC_CHANNELS.BILLING_UPDATE, 1, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.BILLING_DELETE, 1)).rejects.toThrow('locked');
  });
});
