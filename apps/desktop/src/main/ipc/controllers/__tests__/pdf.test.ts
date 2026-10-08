jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('node:fs', () => ({
  constants: { F_OK: 0 },
}));

jest.mock('node:fs/promises', () => ({
  access: jest.fn(),
  copyFile: jest.fn(),
  unlink: jest.fn(),
}));

jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(),
    focus: jest.fn(),
  },
  BrowserWindow: class BrowserWindow {},
}));

jest.mock('../../../adapters/audit/audit', () => ({
  auditService: { log: jest.fn() },
}));

jest.mock('../../../adapters/pdf', () => ({
  generateBillingPDFWithLatex: jest.fn(),
  generateBillingPDF: jest.fn(),
  generatePDFFileName: jest.fn(() => 'facture_ada.pdf'),
  savePDFDialog: jest.fn(),
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    getPatientById: jest.fn(),
    getInvoiceById: jest.fn(),
    getPractitioner: jest.fn(),
    updateQuote: jest.fn(),
    createQuote: jest.fn(),
    updateInvoice: jest.fn(),
    createInvoice: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import fsPromises from 'node:fs/promises';
import path from 'node:path';

import { app, type BrowserWindow } from 'electron';

import {
  generateBillingPDF,
  generateBillingPDFWithLatex,
  generatePDFFileName,
  savePDFDialog,
} from '../../../adapters/pdf';
import { ensureUnlocked } from '../../../adapters/security';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import {
  focusMainWindow,
  focusMainWindowAfterSystemCredential,
  registerPDFHandlers,
  setMainWindow,
} from '../pdf';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerPDFHandlers();

const tempDir = path.resolve('practice-temp');
const docsDir = path.resolve('practice-docs');
const managed = (name: string): string => path.join(tempDir, name);

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const getPath = mockedFn(app.getPath);
const focusApp = mockedFn(app.focus);
const access = mockedFn(fsPromises.access);
const copyFile = mockedFn(fsPromises.copyFile);
const unlink = mockedFn(fsPromises.unlink);
const generateLatex = mockedFn(generateBillingPDFWithLatex);
const generatePdf = mockedFn(generateBillingPDF);
const saveDialog = mockedFn(savePDFDialog);
const getPatientById = mockedFn(persistence.getPatientById);
const getInvoiceById = mockedFn(persistence.getInvoiceById);
const getPractitioner = mockedFn(persistence.getPractitioner);
const updateQuote = mockedFn(persistence.updateQuote);
const createQuote = mockedFn(persistence.createQuote);
const updateInvoice = mockedFn(persistence.updateInvoice);
const createInvoice = mockedFn(persistence.createInvoice);

type FakeWindow = {
  isDestroyed: () => boolean;
  isMinimized: () => boolean;
  restore: jest.Mock;
  show: () => void;
  focus: jest.Mock;
  moveTop?: jest.Mock;
  webContents: { isDestroyed: () => boolean; focus: jest.Mock };
};

const asWindow = (win: FakeWindow | null): BrowserWindow | null =>
  win as unknown as BrowserWindow | null;

const makeWindow = (options: {
  readonly destroyed?: boolean;
  readonly minimized?: boolean;
  readonly webDestroyed?: boolean;
  readonly moveTop?: boolean;
  readonly showError?: Error | string;
}): FakeWindow => {
  const win: FakeWindow = {
    isDestroyed: () => options.destroyed === true,
    isMinimized: () => options.minimized === true,
    restore: jest.fn(),
    show: () => {
      if (options.showError !== undefined) {
        throw options.showError;
      }
    },
    focus: jest.fn(),
    webContents: {
      isDestroyed: () => options.webDestroyed === true,
      focus: jest.fn(),
    },
  };
  if (options.moveTop !== false) {
    win.moveTop = jest.fn();
  }
  return win;
};

const invoiceRecord = {
  id: 4,
  patientId: 3,
  manualRecipient: undefined as string | undefined,
  recipientTopInfoSegments: ['top'] as string[] | undefined,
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
  signaturePath: 'sig.png',
};

describe('pdf IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    getPath.mockImplementation(name => (name === 'temp' ? tempDir : docsDir));
    focusApp.mockImplementation(() => undefined);
    access.mockResolvedValue(undefined);
    copyFile.mockResolvedValue(undefined);
    unlink.mockResolvedValue(undefined);
    mockedFn(generatePDFFileName).mockReturnValue('facture_ada.pdf');
    generateLatex.mockResolvedValue(managed('invoice_new.pdf'));
    generatePdf.mockResolvedValue(managed('invoice_pdfkit.pdf'));
    saveDialog.mockResolvedValue(path.join(docsDir, 'saved.pdf'));
    getPatientById.mockReturnValue({ firstName: 'Ada', lastName: 'Lovelace' });
    getInvoiceById.mockReturnValue({ createdAt: '2020-01-01' });
    getPractitioner.mockReturnValue(practitioner);
    createQuote.mockReturnValue({ id: 6 });
    createInvoice.mockReturnValue({ id: 4 });
    setMainWindow(null);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('generates with LaTeX by default, then reuses PDF services', async () => {
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, { totalAmount: 10 })).resolves.toEqual({
      success: true,
      path: managed('invoice_new.pdf'),
    });
    await expect(
      invokeHandler(IPC_CHANNELS.PDF_GENERATE, { totalAmount: 10 }, true)
    ).resolves.toEqual({ success: true, path: managed('invoice_new.pdf') });
  });

  it('falls back to PDFKit and reports a double failure', async () => {
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, {}, false)).resolves.toEqual({
      success: true,
      path: managed('invoice_pdfkit.pdf'),
    });
    generateLatex.mockRejectedValueOnce(new Error('latex'));
    generatePdf.mockResolvedValueOnce(managed('invoice_pdfkit.pdf'));
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, {}, true)).resolves.toEqual({
      success: true,
      path: managed('invoice_pdfkit.pdf'),
    });
    generateLatex.mockRejectedValueOnce(new Error('latex'));
    generatePdf.mockRejectedValueOnce(new Error('pdfkit'));
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, {}, true)).resolves.toEqual({
      success: false,
      error: 'pdfkit',
    });
  });

  it('reports an empty path and a generation exception', async () => {
    generatePdf.mockResolvedValueOnce('');
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, {}, false)).resolves.toEqual({
      success: false,
      error: 'No PDF path generated',
    });
    ensureUnlockedMock.mockImplementationOnce(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.PDF_GENERATE, {}, false)).resolves.toEqual({
      success: false,
      error: 'locked',
    });
  });

  it('rejects an unmanaged path and a missing source file', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.PDF_SAVE, path.join(docsDir, 'facture_a.pdf'))
    ).resolves.toEqual({ success: false, error: 'Invalid source PDF file' });
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('notes.pdf'))).resolves.toEqual({
      success: false,
      error: 'Invalid source PDF file',
    });
    access.mockRejectedValue(new Error('missing'));
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'))).resolves.toEqual({
      success: false,
      error: 'Source PDF file not found',
    });
  });

  it('saves a quote preview using the source name or a dated fallback', async () => {
    access.mockResolvedValue(undefined);
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('devis_a.pdf'))).resolves.toEqual({
      success: true,
      path: path.join(docsDir, 'saved.pdf'),
    });
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'))).resolves.toEqual({
      success: true,
      path: path.join(docsDir, 'saved.pdf'),
    });
    saveDialog.mockResolvedValueOnce('');
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_b.pdf'))).resolves.toEqual({
      success: false,
      cancelled: true,
    });
  });

  it('builds a patient filename and saves quote updates or creates', async () => {
    const visible = makeWindow({});
    setMainWindow(asWindow(visible));
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 }, 5);
    getInvoiceById.mockReturnValueOnce(null);
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 }, 5);
    getPatientById.mockReturnValueOnce(null);
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: null });
    await invokeHandler(
      IPC_CHANNELS.PDF_SAVE,
      managed('devis_a.pdf'),
      undefined,
      undefined,
      { patientId: 3 },
      8
    );
    expect(updateQuote).toHaveBeenCalled();
    await invokeHandler(
      IPC_CHANNELS.PDF_SAVE,
      managed('devis_a.pdf'),
      undefined,
      undefined,
      { patientId: 3 },
      0
    );
    expect(createQuote).toHaveBeenCalled();
    setMainWindow(null);
  });

  it('regenerates an invoice while saving, including address and cleanup branches', async () => {
    getInvoiceById.mockImplementation(id =>
      id === 4 ? invoiceRecord : { createdAt: '2020-01-01' }
    );
    const saved = await invokeHandler(
      IPC_CHANNELS.PDF_SAVE,
      managed('facture_a.pdf'),
      { patientId: 3 },
      4
    );
    expect(saved).toEqual({ success: true, path: path.join(docsDir, 'saved.pdf') });
    expect(updateInvoice).toHaveBeenCalled();
    createInvoice.mockReturnValueOnce({ id: 0 });
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    createInvoice.mockReturnValue({ id: 4 });
    getInvoiceById.mockReturnValue(null);
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    getInvoiceById.mockReturnValue({ ...invoiceRecord, patientId: 0, manualRecipient: undefined });
    getPractitioner.mockReturnValue(practitioner);
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    getInvoiceById.mockReturnValue({
      ...invoiceRecord,
      patientId: 0,
      manualRecipient: 'Cabinet',
      recipientTopInfoSegments: [],
    });
    getPractitioner.mockReturnValue({ ...practitioner, address: '' });
    generateLatex.mockRejectedValueOnce(new Error('latex'));
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    getInvoiceById.mockReturnValue({
      ...invoiceRecord,
      recipientTopInfoSegments: undefined,
    });
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '',
      city: 'Paris',
    });
    generateLatex.mockResolvedValue(managed('gone.pdf'));
    access.mockImplementation(async filePath => {
      if (String(filePath).includes('gone')) {
        throw new Error('gone');
      }
    });
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    getPractitioner.mockReturnValue({
      ...practitioner,
      address: '1 rue',
      postalCode: '75001',
      city: '',
    });
    getPatientById.mockReturnValue(null);
    getInvoiceById.mockReturnValue({ ...invoiceRecord, manualRecipient: 'Cabinet' });
    generateLatex.mockResolvedValue(managed('invoice_new.pdf'));
    access.mockResolvedValue(undefined);
    unlink.mockRejectedValue(new Error('busy'));
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
    getPractitioner.mockReturnValue(null);
    getInvoiceById.mockReturnValue({ ...invoiceRecord, manualRecipient: 'Cabinet' });
    unlink.mockResolvedValue(undefined);
    await invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'), { patientId: 3 });
  });

  it('returns an error response when saving throws', async () => {
    copyFile.mockRejectedValue(new Error('copy failed'));
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, managed('facture_a.pdf'))).resolves.toEqual({
      success: false,
      error: 'copy failed',
    });
  });

  it('focuses, restores, and ignores focus failures', () => {
    focusMainWindow();
    const minimized = makeWindow({ minimized: true });
    setMainWindow(asWindow(minimized));
    focusMainWindow();
    expect(minimized.restore).toHaveBeenCalled();
    const plain = makeWindow({ webDestroyed: true });
    setMainWindow(asWindow(plain));
    focusMainWindow();
    const noMove = makeWindow({ moveTop: false });
    setMainWindow(asWindow(noMove));
    focusApp.mockImplementationOnce(() => {
      throw new Error('steal');
    });
    focusMainWindow();
    setMainWindow(asWindow(makeWindow({ showError: new Error('show') })));
    focusMainWindow();
    setMainWindow(asWindow(makeWindow({ showError: 'show' })));
    focusMainWindow();
    setMainWindow(asWindow(makeWindow({ destroyed: true })));
    focusMainWindow();
  });

  it('repeats focus after a system credential on Windows and skips that on other platforms', () => {
    jest.useFakeTimers();
    setMainWindow(asWindow(makeWindow({})));
    focusMainWindowAfterSystemCredential();
    jest.advanceTimersByTime(600);
    jest.useRealTimers();
    const originalPlatform = process.platform;
    Object.defineProperty(process, 'platform', { value: 'linux', configurable: true });
    setMainWindow(asWindow(makeWindow({})));
    focusMainWindow();
    focusMainWindowAfterSystemCredential();
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
  });
});
