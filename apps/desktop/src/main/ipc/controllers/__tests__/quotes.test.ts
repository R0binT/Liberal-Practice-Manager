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

jest.mock('../../../composition/quote-use-cases-instance', () => ({
  quoteUseCases: {
    listQuotesPage: jest.fn(),
    getQuoteById: jest.fn(),
    getNextQuoteIdentifier: jest.fn(),
    updateQuote: jest.fn(),
    deleteQuote: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
    getQuoteById: jest.fn(),
    getPatientById: jest.fn(),
    getPractitioner: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { generateBillingPDF, generateBillingPDFWithLatex } from '../../../adapters/pdf';
import { ensureUnlocked } from '../../../adapters/security';
import { quoteUseCases } from '../../../composition/quote-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerQuoteHandlers } from '../quotes';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerQuoteHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const listQuotesPage = mockedFn(quoteUseCases.listQuotesPage);
const getQuoteByIdUseCase = mockedFn(quoteUseCases.getQuoteById);
const getNextQuoteIdentifier = mockedFn(quoteUseCases.getNextQuoteIdentifier);
const updateQuote = mockedFn(quoteUseCases.updateQuote);
const deleteQuote = mockedFn(quoteUseCases.deleteQuote);
const getQuoteById = mockedFn(persistence.getQuoteById);
const getPatientById = mockedFn(persistence.getPatientById);
const getPractitioner = mockedFn(persistence.getPractitioner);
const generateLatex = mockedFn(generateBillingPDFWithLatex);
const generatePdf = mockedFn(generateBillingPDF);

const quote = {
  id: 8,
  patientId: 3,
  manualRecipient: undefined,
  recipientDisplayFields: [],
  sessions: [],
  totalAmount: 80,
  totalDuration: 45,
  createdAt: '2024-01-02',
  quoteIdentifier: 'D-1',
  quoteValidityDays: 30,
  paymentConditions: 'cash',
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

describe('quote IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    listQuotesPage.mockReturnValue({ items: [] });
    getQuoteByIdUseCase.mockReturnValue(quote);
    getNextQuoteIdentifier.mockReturnValue('D-2');
    updateQuote.mockReturnValue(quote);
    deleteQuote.mockReturnValue({ success: true });
    getQuoteById.mockReturnValue(quote);
    getPatientById.mockReturnValue({ id: 3, firstName: 'Ada', lastName: 'Lovelace' });
    getPractitioner.mockReturnValue(practitioner);
    generateLatex.mockResolvedValue('C:\\temp\\devis.pdf');
    generatePdf.mockResolvedValue('C:\\temp\\devis-pdfkit.pdf');
  });

  it('lists quotes with a complete query and with fallbacks', async () => {
    await invokeHandler(IPC_CHANNELS.QUOTES_LIST_PAGE, {
      patientNameQuery: 'ada',
      createdFrom: '2024-01-01',
      createdTo: '2024-02-01',
      page: 2,
      pageSize: 5,
    });
    expect(listQuotesPage).toHaveBeenCalledWith({
      patientNameQuery: 'ada',
      createdFrom: '2024-01-01',
      createdTo: '2024-02-01',
      page: 2,
      pageSize: 5,
    });
    await invokeHandler(IPC_CHANNELS.QUOTES_LIST_PAGE, {
      patientNameQuery: 1,
      createdFrom: 1,
      createdTo: 1,
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    await invokeHandler(IPC_CHANNELS.QUOTES_LIST_PAGE, { page: '1', pageSize: false });
    expect(listQuotesPage).toHaveBeenLastCalledWith({
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 25,
    });
  });

  it('gets, updates, deletes, and numbers quotes', async () => {
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_GET_BY_ID, 8)).resolves.toEqual(quote);
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_GET_NEXT_IDENTIFIER)).resolves.toBe('D-2');
    await expect(
      invokeHandler(IPC_CHANNELS.QUOTES_UPDATE, 8, { totalAmount: 90 })
    ).resolves.toEqual(quote);
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_DELETE, 8)).resolves.toEqual({ success: true });
  });

  it('rethrows quote query and command failures', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_LIST_PAGE, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_GET_BY_ID, 8)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_GET_NEXT_IDENTIFIER)).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_UPDATE, 8, {})).rejects.toThrow('locked');
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_DELETE, 8)).rejects.toThrow('locked');
  });

  it('regenerates a quote with LaTeX, then reuses PDF services for the PDFKit fallback', async () => {
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: true,
      path: 'C:\\temp\\devis.pdf',
    });
    generateLatex.mockRejectedValueOnce(new Error('latex'));
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '',
      city: 'Paris',
    });
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: true,
      path: 'C:\\temp\\devis-pdfkit.pdf',
    });
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '',
      postalCode: '75001',
      city: '',
    });
    getQuoteById.mockReturnValue({ ...quote, patientId: 0 });
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: true,
      path: 'C:\\temp\\devis.pdf',
    });
    getQuoteById.mockReturnValue({ ...quote, patientId: 3 });
    getPatientById.mockReturnValue(null);
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '75001',
      city: '',
    });
    await invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8);
  });

  it('returns an error when the quote or practitioner is missing', async () => {
    getQuoteById.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: false,
      error: 'Quote not found',
    });
    getQuoteById.mockReturnValue(quote);
    getPractitioner.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: false,
      error: 'Practitioner information not found',
    });
  });

  it('returns an error response when regeneration throws', async () => {
    getQuoteById.mockImplementation(() => {
      throw new Error('db');
    });
    await expect(invokeHandler(IPC_CHANNELS.QUOTES_REGENERATE, 8)).resolves.toEqual({
      success: false,
      error: 'db',
    });
  });
});
