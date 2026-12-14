jest.mock('electron', () => ({
  BrowserWindow: class BrowserWindow {},
}));

jest.mock('../controllers/auth', () => ({ registerAuthHandlers: jest.fn() }));
jest.mock('../controllers/patients', () => ({ registerPatientHandlers: jest.fn() }));
jest.mock('../controllers/billing', () => ({ registerBillingHandlers: jest.fn() }));
jest.mock('../controllers/calendar', () => ({ registerCalendarHandlers: jest.fn() }));
jest.mock('../controllers/pdf', () => ({
  registerPDFHandlers: jest.fn(),
  setMainWindow: jest.fn(),
}));
jest.mock('../controllers/invoices', () => ({ registerInvoiceHandlers: jest.fn() }));
jest.mock('../controllers/quotes', () => ({ registerQuoteHandlers: jest.fn() }));
jest.mock('../controllers/practitioner', () => ({ registerPractitionerHandlers: jest.fn() }));
jest.mock('../controllers/data', () => ({ registerDataHandlers: jest.fn() }));
jest.mock('../controllers/invoice-folder', () => ({ registerInvoiceFolderHandlers: jest.fn() }));
jest.mock('../controllers/doctolib', () => ({ registerDoctolibHandlers: jest.fn() }));
jest.mock('../controllers/shell', () => ({ registerShellHandlers: jest.fn() }));
jest.mock('../controllers/email', () => ({ registerEmailHandlers: jest.fn() }));
jest.mock('../controllers/gdpr', () => ({ registerGdprHandlers: jest.fn() }));
jest.mock('../controllers/sync', () => ({ registerSyncHandlers: jest.fn() }));
jest.mock('../controllers/reminders', () => ({ registerReminderHandlers: jest.fn() }));
jest.mock('../controllers/commercial', () => ({ registerCommercialHandlers: jest.fn() }));

import type { BrowserWindow } from 'electron';

import { registerAuthHandlers } from '../controllers/auth';
import { registerBillingHandlers } from '../controllers/billing';
import { registerCalendarHandlers } from '../controllers/calendar';
import { registerCommercialHandlers } from '../controllers/commercial';
import { registerDataHandlers } from '../controllers/data';
import { registerDoctolibHandlers } from '../controllers/doctolib';
import { registerEmailHandlers } from '../controllers/email';
import { registerGdprHandlers } from '../controllers/gdpr';
import { registerInvoiceFolderHandlers } from '../controllers/invoice-folder';
import { registerInvoiceHandlers } from '../controllers/invoices';
import { registerPatientHandlers } from '../controllers/patients';
import { registerPDFHandlers, setMainWindow } from '../controllers/pdf';
import { registerPractitionerHandlers } from '../controllers/practitioner';
import { registerQuoteHandlers } from '../controllers/quotes';
import { registerReminderHandlers } from '../controllers/reminders';
import { registerShellHandlers } from '../controllers/shell';
import { registerSyncHandlers } from '../controllers/sync';
import { registerAllHandlers, setMainWindowForHandlers } from '../index';

const asMock = <T extends (...args: never[]) => unknown>(fn: T): jest.MockedFunction<T> =>
  fn as jest.MockedFunction<T>;

describe('registerAllHandlers', () => {
  it('registers every IPC controller', () => {
    registerAllHandlers();
    expect(asMock(registerAuthHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerPatientHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerBillingHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerCalendarHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerPDFHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerInvoiceHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerQuoteHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerPractitionerHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerDataHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerInvoiceFolderHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerDoctolibHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerShellHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerEmailHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerGdprHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerSyncHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerReminderHandlers)).toHaveBeenCalledTimes(1);
    expect(asMock(registerCommercialHandlers)).toHaveBeenCalledTimes(1);
  });

  it('forwards the main window to PDF handlers', () => {
    setMainWindowForHandlers(null);
    const window = {} as BrowserWindow;
    setMainWindowForHandlers(window);
    expect(asMock(setMainWindow)).toHaveBeenNthCalledWith(1, null);
    expect(asMock(setMainWindow)).toHaveBeenNthCalledWith(2, window);
  });
});
