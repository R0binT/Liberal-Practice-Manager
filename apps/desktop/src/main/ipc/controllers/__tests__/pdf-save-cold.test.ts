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
  app: { getPath: jest.fn(), focus: jest.fn() },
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

import { app } from 'electron';

import { savePDFDialog } from '../../../adapters/pdf';
import { ensureUnlocked } from '../../../adapters/security';
import { IPC_CHANNELS } from '../../../config/constants';
import { registerPDFHandlers } from '../pdf';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerPDFHandlers();

const tempDir = path.resolve('practice-temp');

describe('pdf save cold start', () => {
  beforeEach(() => {
    mockedFn(ensureUnlocked).mockImplementation(() => undefined);
    mockedFn(app.getPath).mockImplementation((name: unknown) =>
      name === 'temp' ? tempDir : path.resolve('practice-docs')
    );
    mockedFn(fsPromises.access).mockResolvedValue(undefined);
    mockedFn(fsPromises.unlink).mockResolvedValue(undefined);
    mockedFn(savePDFDialog).mockResolvedValue('');
  });

  it('loads PDF services on the first save', async () => {
    const source = path.join(tempDir, 'facture_cold.pdf');
    await expect(invokeHandler(IPC_CHANNELS.PDF_SAVE, source)).resolves.toEqual({
      success: false,
      cancelled: true,
    });
  });
});
