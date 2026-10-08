jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/pdf', () => ({
  generateBillingPDFWithLatex: jest.fn(),
  generateBillingPDF: jest.fn(),
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../composition/invoice-use-cases-instance', () => ({
  invoiceUseCases: {
    listInvoicesPage: jest.fn(),
    getInvoiceById: jest.fn(),
    getNextInvoiceIdentifier: jest.fn(),
    updateInvoice: jest.fn(),
    deleteInvoice: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
    getInvoiceById: jest.fn(),
    getPatientById: jest.fn(),
    getPractitioner: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { generateBillingPDF, generateBillingPDFWithLatex } from '../../../adapters/pdf';
import { ensureUnlocked } from '../../../adapters/security';
import { invoiceUseCases } from '../../../composition/invoice-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerInvoiceHandlers } from '../invoices';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerInvoiceHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const listInvoicesPage = mockedFn(invoiceUseCases.listInvoicesPage);
const getInvoiceByIdUseCase = mockedFn(invoiceUseCases.getInvoiceById);
const getNextInvoiceIdentifier = mockedFn(invoiceUseCases.getNextInvoiceIdentifier);
const updateInvoice = mockedFn(invoiceUseCases.updateInvoice);
const deleteInvoice = mockedFn(invoiceUseCases.deleteInvoice);
const getInvoiceById = mockedFn(persistence.getInvoiceById);
const getPatientById = mockedFn(persistence.getPatientById);
const getPractitioner = mockedFn(persistence.getPractitioner);
const generateLatex = mockedFn(generateBillingPDFWithLatex);
const generatePdf = mockedFn(generateBillingPDF);

const invoice = {
  id: 9,
  patientId: 3,
  manualRecipient: undefined as string | undefined,
  recipientTopInfoSegments: ['line'] as string[] | undefined,
  recipientDisplayFields: [],
  sessions: [],
  totalAmount: 80,
  totalDuration: 45,
  periodStart: '2024-01-01',
  periodEnd: '2024-01-31',
  createdAt: '2024-01-02',
  invoiceIdentifier: 'F-1',
};

const practitioner = {
  name: 'Ada',
  title: 'Psychologue',
  address: '1 rue',
  postalCode: '75001',
  city: 'Paris',
  phone: '0102',
  email: 'ada@example.com',
  siret: '123',
  adeli: '456',
  signaturePath: 'C:\\sig.png',
};

describe('invoice IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    listInvoicesPage.mockReturnValue({ items: [] });
    getInvoiceByIdUseCase.mockReturnValue(invoice);
    getNextInvoiceIdentifier.mockReturnValue('F-2');
    updateInvoice.mockReturnValue(invoice);
    deleteInvoice.mockReturnValue({ success: true });
    getInvoiceById.mockReturnValue(invoice);
    getPatientById.mockReturnValue({ id: 3, firstName: 'Ada', lastName: 'Lovelace' });
    getPractitioner.mockReturnValue(practitioner);
    generateLatex.mockResolvedValue('C:\\temp\\facture.pdf');
    generatePdf.mockResolvedValue('C:\\temp\\facture-pdfkit.pdf');
  });

  it('lists invoices with a patient id and with fallbacks', async () => {
    await invokeHandler(IPC_CHANNELS.INVOICES_LIST_PAGE, {
      patientId: 3,
      patientNameQuery: 'ada',
      createdFrom: '2024-01-01',
      createdTo: '2024-02-01',
      page: 1,
      pageSize: 5,
    });
    expect(listInvoicesPage).toHaveBeenCalledWith({
      patientId: 3,
      patientNameQuery: 'ada',
      createdFrom: '2024-01-01',
      createdTo: '2024-02-01',
      page: 1,
      pageSize: 5,
    });
    await invokeHandler(IPC_CHANNELS.INVOICES_LIST_PAGE, {
      patientId: Number.POSITIVE_INFINITY,
      patientNameQuery: 1,
      createdFrom: 1,
      createdTo: 1,
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    await invokeHandler(IPC_CHANNELS.INVOICES_LIST_PAGE, { patientId: 'x' });
    await invokeHandler(IPC_CHANNELS.INVOICES_LIST_PAGE, {
      page: '1',
      pageSize: false,
      patientId: 0,
    });
    expect(listInvoicesPage).toHaveBeenLastCalledWith({
      patientId: 0,
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 25,
    });
  });

  it('gets, updates, deletes, and numbers invoices', async () => {
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_GET_BY_ID, 9)).resolves.toEqual(invoice);
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_GET_NEXT_IDENTIFIER)).resolves.toBe('F-2');
    await expect(
      invokeHandler(IPC_CHANNELS.INVOICES_UPDATE, 9, { totalAmount: 90 })
    ).resolves.toEqual(invoice);
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_DELETE, 9)).resolves.toEqual({
      success: true,
    });
  });

  it('rethrows invoice query and command failures', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_LIST_PAGE, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_GET_BY_ID, 9)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_GET_NEXT_IDENTIFIER)).rejects.toThrow(
      'locked'
    );
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_UPDATE, 9, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_DELETE, 9)).rejects.toThrow('locked');
  });

  it('regenerates with LaTeX, then reuses PDF services across address shapes', async () => {
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: true,
      path: 'C:\\temp\\facture.pdf',
    });
    generateLatex.mockRejectedValueOnce(new Error('latex'));
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '',
      city: 'Paris',
    });
    getInvoiceById.mockReturnValue({ ...invoice, recipientTopInfoSegments: [] });
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: true,
      path: 'C:\\temp\\facture-pdfkit.pdf',
    });
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '75001',
      city: '',
      signaturePath: undefined,
    });
    getInvoiceById.mockReturnValue({
      ...invoice,
      patientId: 0,
      manualRecipient: 'Cabinet',
      recipientTopInfoSegments: undefined,
    });
    await invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9);
    getPractitioner.mockReturnValue(null);
    getInvoiceById.mockReturnValue({ ...invoice, patientId: 3, manualRecipient: 'Cabinet' });
    getPatientById.mockReturnValue({ id: 3, firstName: 'Ada', lastName: 'Lovelace' });
    await invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9);
    getInvoiceById.mockReturnValue({ ...invoice, patientId: 3, manualRecipient: 'Cabinet' });
    getPatientById.mockReturnValue(null);
    getPractitioner.mockReturnValue({ ...practitioner, address: '' });
    await invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9);
  });

  it('returns an error when the invoice or recipient is missing', async () => {
    getInvoiceById.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: false,
      error: 'Invoice not found',
    });
    getInvoiceById.mockReturnValue({ ...invoice, patientId: 0, manualRecipient: undefined });
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: false,
      error: 'Invoice has no patient or manual recipient',
    });
    getInvoiceById.mockReturnValue({ ...invoice, patientId: 3 });
    getPatientById.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: false,
      error: 'Invoice has no patient or manual recipient',
    });
  });

  it('returns an error response when regeneration throws', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.INVOICES_REGENERATE, 9)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });
});
