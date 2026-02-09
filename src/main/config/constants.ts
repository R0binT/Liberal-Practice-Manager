/**
 * Application constants
 */

export const APP_NAME = 'Gestionnaire Cabinet Liberal';

/**
 * Window configuration
 */
export const WINDOW_CONFIG = {
  width: 1200,
  height: 800,
  minWidth: 800,
  minHeight: 600,
} as const;

/**
 * IPC Channel names
 */
export const IPC_CHANNELS = {
  // Patients
  PATIENTS_GET_ALL: 'patients:getAll',
  PATIENTS_GET_BY_ID: 'patients:getById',
  PATIENTS_CREATE: 'patients:create',
  PATIENTS_UPDATE: 'patients:update',
  PATIENTS_DELETE: 'patients:delete',

  // Billing
  BILLING_CREATE: 'billing:create',
  BILLING_GET_BY_PATIENT: 'billing:getByPatient',
  BILLING_GET_ALL: 'billing:getAll',
  BILLING_UPDATE: 'billing:update',
  BILLING_DELETE: 'billing:delete',

  // PDF
  PDF_GENERATE: 'pdf:generate',
  PDF_SAVE: 'pdf:save',

  // Practitioner
  PRACTITIONER_GET: 'practitioner:get',
  PRACTITIONER_UPDATE: 'practitioner:update',
  PRACTITIONER_GET_SIGNATURE: 'practitioner:getSignature',

  // Invoices
  INVOICES_GET_ALL: 'invoices:getAll',
  INVOICES_GET_BY_ID: 'invoices:getById',
  INVOICES_UPDATE: 'invoices:update',
  INVOICES_DELETE: 'invoices:delete',
  INVOICES_REGENERATE: 'invoices:regenerate',
  INVOICES_GET_NEXT_IDENTIFIER: 'invoices:getNextIdentifier',

  // Quotes
  QUOTES_GET_ALL: 'quotes:getAll',
  QUOTES_GET_BY_ID: 'quotes:getById',
  QUOTES_UPDATE: 'quotes:update',
  QUOTES_DELETE: 'quotes:delete',
  QUOTES_REGENERATE: 'quotes:regenerate',
  QUOTES_GET_NEXT_IDENTIFIER: 'quotes:getNextIdentifier',

  // Data
  DATA_EXPORT: 'data:export',
  DATA_IMPORT: 'data:import',
  DATA_EXPORT_MONTHLY_REVENUE: 'data:exportMonthlyRevenue',
  DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS: 'data:exportMonthlyRevenueByMonths',
  DATA_EXPORT_MONTHLY_REVENUE_BY_APPOINTMENTS: 'data:exportMonthlyRevenueByAppointments',

  // Doctolib
  DOCTOLIB_IMPORT_PATIENTS: 'doctolib:importPatients',
  DOCTOLIB_IMPORT_APPOINTMENTS: 'doctolib:importAppointments',
  DOCTOLIB_PROCESS_PATIENT: 'doctolib:processPatient',

  // Shell
  SHELL_SHOW_ITEM_IN_FOLDER: 'shell:showItemInFolder',
} as const;

/**
 * Content Security Policy
 */
export const CSP_HEADER = [
  "default-src 'self';",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval';",
  "style-src 'self' 'unsafe-inline';",
  "img-src 'self' data: blob:;",
  "font-src 'self' data:;",
  "connect-src 'self' ws: wss: https://api-adresse.data.gouv.fr;",
].join(' ');
