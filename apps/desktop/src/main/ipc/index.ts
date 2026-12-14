/**
 * IPC registration (driving adapters / controllers).
 */

import { BrowserWindow } from 'electron';

import { registerAuthHandlers } from './controllers/auth';
import { registerBillingHandlers } from './controllers/billing';
import { registerCalendarHandlers } from './controllers/calendar';
import { registerCommercialHandlers } from './controllers/commercial';
import { registerDataHandlers } from './controllers/data';
import { registerDoctolibHandlers } from './controllers/doctolib';
import { registerEmailHandlers } from './controllers/email';
import { registerGdprHandlers } from './controllers/gdpr';
import { registerInvoiceFolderHandlers } from './controllers/invoice-folder';
import { registerInvoiceHandlers } from './controllers/invoices';
import { registerPatientHandlers } from './controllers/patients';
import { registerPDFHandlers, setMainWindow } from './controllers/pdf';
import { registerPractitionerHandlers } from './controllers/practitioner';
import { registerQuoteHandlers } from './controllers/quotes';
import { registerReminderHandlers } from './controllers/reminders';
import { registerShellHandlers } from './controllers/shell';
import { registerSyncHandlers } from './controllers/sync';

/**
 * Register all IPC channels
 */
export function registerAllHandlers(): void {
  registerAuthHandlers();
  registerPatientHandlers();
  registerBillingHandlers();
  registerCalendarHandlers();
  registerPDFHandlers();
  registerInvoiceHandlers();
  registerQuoteHandlers();
  registerPractitionerHandlers();
  registerDataHandlers();
  registerInvoiceFolderHandlers();
  registerDoctolibHandlers();
  registerShellHandlers();
  registerEmailHandlers();
  registerGdprHandlers();
  registerSyncHandlers();
  registerReminderHandlers();
  registerCommercialHandlers();
}

/**
 * Set the main window reference for controllers that need it
 */
export function setMainWindowForHandlers(window: BrowserWindow | null): void {
  setMainWindow(window);
}
