/**
 * IPC handlers registration
 */

import { BrowserWindow } from 'electron';

import { registerAuthHandlers } from './handlers/auth';
import { registerBillingHandlers } from './handlers/billing';
import { registerCalendarHandlers } from './handlers/calendar';
import { registerDataHandlers } from './handlers/data';
import { registerDoctolibHandlers } from './handlers/doctolib';
import { registerEmailHandlers } from './handlers/email';
import { registerGdprHandlers } from './handlers/gdpr';
import { registerInvoiceHandlers } from './handlers/invoices';
import { registerPatientHandlers } from './handlers/patients';
import { registerPDFHandlers, setMainWindow } from './handlers/pdf';
import { registerPractitionerHandlers } from './handlers/practitioner';
import { registerQuoteHandlers } from './handlers/quotes';
import { registerShellHandlers } from './handlers/shell';
import { registerSyncHandlers } from './handlers/sync';

/**
 * Register all IPC handlers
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
  registerDoctolibHandlers();
  registerShellHandlers();
  registerEmailHandlers();
  registerGdprHandlers();
  registerSyncHandlers();
}

/**
 * Set the main window reference for handlers that need it
 */
export function setMainWindowForHandlers(window: BrowserWindow | null): void {
  setMainWindow(window);
}
