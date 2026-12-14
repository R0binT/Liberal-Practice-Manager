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
  // Auth
  AUTH_GET_STATUS: 'auth:getStatus',
  AUTH_GET_UNLOCK_KEY_FORMAT: 'auth:getUnlockKeyFormat',
  AUTH_SETUP: 'auth:setup',
  AUTH_SETUP_WITHOUT_SESSION_LOCK: 'auth:setupWithoutSessionLock',
  AUTH_SETUP_WITH_OS_UNLOCK: 'auth:setupWithOsUnlock',
  AUTH_IS_SESSION_LOCK_DISABLED: 'auth:isSessionLockDisabled',
  AUTH_UNLOCK: 'auth:unlock',
  AUTH_LOCK: 'auth:lock',
  AUTH_MIGRATE_APP_PASSWORD: 'auth:migrateAppPassword',
  AUTH_CHANGE_APP_PASSWORD: 'auth:changeAppPassword',
  /** Main → renderer: session was locked from the OS (sleep, screen lock). */
  AUTH_SESSION_LOCKED: 'auth:sessionLocked',
  /** Main → renderer: auth status changed after unlock/lock/setup (keeps UI in sync). */
  AUTH_STATUS_CHANGED: 'auth:statusChanged',
  AUTH_GET_OS_UNLOCK_STATE: 'auth:getOsUnlockState',
  AUTH_ENABLE_OS_UNLOCK: 'auth:enableOsUnlock',
  AUTH_DISABLE_OS_UNLOCK: 'auth:disableOsUnlock',
  AUTH_UNLOCK_WITH_OS: 'auth:unlockWithOs',

  /** Renderer asks main to focus the BrowserWindow (e.g. after Windows Hello). */
  WINDOW_FOCUS_MAIN: 'window:focusMain',

  // Patients
  PATIENTS_LIST_PAGE: 'patients:listPage',
  PATIENTS_GET_BY_ID: 'patients:getById',
  PATIENTS_CREATE: 'patients:create',
  PATIENTS_UPDATE: 'patients:update',
  PATIENTS_DELETE: 'patients:delete',

  // Billing
  BILLING_CREATE: 'billing:create',
  BILLING_GET_BY_ID: 'billing:getById',
  BILLING_GET_BY_PATIENT: 'billing:getByPatient',
  BILLING_LIST_PAGE: 'billing:listPage',
  BILLING_LIST_MONTHLY_REVENUE: 'billing:listMonthlyRevenue',
  BILLING_UPDATE: 'billing:update',
  BILLING_DELETE: 'billing:delete',

  // PDF
  PDF_GENERATE: 'pdf:generate',
  PDF_SAVE: 'pdf:save',

  // Practitioner
  PRACTITIONER_GET: 'practitioner:get',
  PRACTITIONER_UPDATE: 'practitioner:update',
  PRACTITIONER_GET_SIGNATURE: 'practitioner:getSignature',
  PRACTITIONER_GET_SIGNATURE_ORIGINAL: 'practitioner:getSignatureOriginal',

  // Invoices
  INVOICES_LIST_PAGE: 'invoices:listPage',
  INVOICES_GET_BY_ID: 'invoices:getById',
  INVOICES_UPDATE: 'invoices:update',
  INVOICES_DELETE: 'invoices:delete',
  INVOICES_REGENERATE: 'invoices:regenerate',
  INVOICES_GET_NEXT_IDENTIFIER: 'invoices:getNextIdentifier',

  // Quotes
  QUOTES_LIST_PAGE: 'quotes:listPage',
  QUOTES_GET_BY_ID: 'quotes:getById',
  QUOTES_UPDATE: 'quotes:update',
  QUOTES_DELETE: 'quotes:delete',
  QUOTES_REGENERATE: 'quotes:regenerate',
  QUOTES_GET_NEXT_IDENTIFIER: 'quotes:getNextIdentifier',

  // Data
  DATA_EXPORT: 'data:export',
  DATA_EXPORT_ENCRYPTED: 'data:exportEncrypted',
  DATA_IMPORT_ENCRYPTED: 'data:importEncrypted',
  DATA_IMPORT: 'data:import',
  DATA_EXPORT_MONTHLY_REVENUE_BY_MONTHS: 'data:exportMonthlyRevenueByMonths',
  INVOICE_FOLDER_GET: 'invoiceFolder:get',
  INVOICE_FOLDER_CHOOSE: 'invoiceFolder:choose',
  INVOICE_FOLDER_IMPORT: 'invoiceFolder:import',

  // Doctolib
  DOCTOLIB_IMPORT_PATIENTS: 'doctolib:importPatients',
  DOCTOLIB_IMPORT_APPOINTMENTS: 'doctolib:importAppointments',
  DOCTOLIB_KEEP_MISSING_APPOINTMENTS: 'doctolib:keepMissingAppointments',
  DOCTOLIB_PROCESS_PATIENT: 'doctolib:processPatient',
  DOCTOLIB_VALIDATE_CSV: 'doctolib:validateCSV',
  DOCTOLIB_CLEANUP_IMPORT: 'doctolib:cleanupImport',

  // Shell
  SHELL_SHOW_ITEM_IN_FOLDER: 'shell:showItemInFolder',

  // Email
  EMAIL_GET_CONFIG: 'email:getConfig',
  EMAIL_SET_USE_GMAIL_SIGNATURE: 'email:setUseGmailSignature',
  EMAIL_SET_CUSTOM_SIGNATURE: 'email:setCustomSignature',
  EMAIL_GET_TEMPLATES: 'email:getTemplates',
  EMAIL_SAVE_TEMPLATES: 'email:saveTemplates',
  EMAIL_CONNECT: 'email:connect',
  EMAIL_DISCONNECT: 'email:disconnect',
  EMAIL_TEST: 'email:test',
  EMAIL_SEND: 'email:send',

  // Calendar sync
  CALENDAR_SYNC_GET_STATUS: 'calendarSync:getStatus',
  CALENDAR_SYNC_SAVE_CONFIG: 'calendarSync:saveConfig',
  CALENDAR_SYNC_APPOINTMENT: 'calendarSync:syncAppointment',
  CALENDAR_SYNC_UPCOMING: 'calendarSync:syncUpcoming',

  // GDPR
  GDPR_GET_AUDIT_LOG: 'gdpr:getAuditLog',
  GDPR_GET_AUDIT_LOG_COUNT: 'gdpr:getAuditLogCount',
  GDPR_EXPORT_PATIENT_DATA: 'gdpr:exportPatientData',
  GDPR_DELETE_PATIENT_DATA: 'gdpr:deletePatientData',
  GDPR_GET_RETENTION_SETTINGS: 'gdpr:getRetentionSettings',
  GDPR_UPDATE_RETENTION_SETTINGS: 'gdpr:updateRetentionSettings',
  GDPR_GET_RETENTION_PREVIEW: 'gdpr:getRetentionPreview',
  GDPR_APPLY_RETENTION: 'gdpr:applyRetention',
  GDPR_GET_DPIA: 'gdpr:getDpia',
  GDPR_SAVE_DPIA: 'gdpr:saveDpia',
  GDPR_GET_ROPA: 'gdpr:getRopa',
  GDPR_SAVE_ROPA: 'gdpr:saveRopa',

  // Reminders
  REMINDERS_LIST_RULES: 'reminders:listRules',
  REMINDERS_PROCESS_DUE: 'reminders:processDue',
  REMINDERS_ENSURE_DEFAULTS: 'reminders:ensureDefaults',
  REMINDERS_UPDATE_RULE: 'reminders:updateRule',

  // Sync
  SYNC_GET_STATUS: 'sync:getStatus',
  SYNC_SAVE_CONFIG: 'sync:saveConfig',
  SYNC_TRIGGER: 'sync:trigger',

  // Commercial license (main-owned entitlement)
  COMMERCIAL_GET_SNAPSHOT: 'commercial:getSnapshot',
  COMMERCIAL_SET_SNAPSHOT: 'commercial:setSnapshot',
} as const;

const CSP_COMMON_DIRECTIVES = [
  "default-src 'self';",
  "style-src 'self' 'unsafe-inline';",
  "img-src 'self' data: blob:;",
  "font-src 'self' data:;",
];

/**
 * Content Security Policy
 */
export const CSP_HEADER_DEV = [
  ...CSP_COMMON_DIRECTIVES,
  "script-src 'self' 'unsafe-inline' 'unsafe-eval';",
  "connect-src 'self' ws: wss: https://api-adresse.data.gouv.fr;",
].join(' ');

export const CSP_HEADER_PROD = [
  ...CSP_COMMON_DIRECTIVES,
  "script-src 'self' 'unsafe-inline';",
  "connect-src 'self' https://api-adresse.data.gouv.fr;",
].join(' ');
