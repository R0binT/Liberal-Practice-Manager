/**
 * Preload script - exposes safe IPC methods to the renderer process
 * See: https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
 */

import { contextBridge, ipcRenderer } from 'electron';

import { IPC_CHANNELS } from '../main/config/constants';
import type {
  Patient,
  PatientListPageResult,
  PatientListQuery,
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  Practitioner,
  Invoice,
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
  CreatePatientInput,
  UpdatePatientInput,
  CreateBillingSessionInput,
  UpdateBillingSessionInput,
  CreateInvoiceInput,
  MonthlyRevenueListPageResult,
  MonthlyRevenueListQuery,
  UpdateInvoiceInput,
  InvoiceListPageResult,
  InvoiceListQuery,
  CreateQuoteInput,
  UpdateQuoteInput,
  UpdatePractitionerInput,
  FileOperationResult,
  ImportResult,
  EmailConfigStatus,
  EmailTemplates,
  SendEmailInput,
  EmailResult,
  ConnectEmailInput,
  CalendarSyncConfig,
  CalendarSyncResult,
  CalendarSyncStatus,
  SyncConfig,
  SyncStatus,
  TriggerSyncResult,
  ReminderRule,
  ReminderProcessingResult,
  UpdateReminderRuleInput,
  CommercialAccessSnapshot,
} from '../shared/types';
import type {
  AuditLogEntry,
  AuditLogFilters,
  RetentionSettings,
  RetentionPreview,
  DpiaData,
  RopaData,
} from '../shared/types/gdpr';
import type {
  InvoiceFolderChooseResult,
  InvoiceFolderGetResult,
  InvoiceFolderImportResult,
} from '../shared/types/invoice-folder';
import type { BillingInfo, PDFGenerationResult } from '../shared/types/pdf';

type AuthStatus = 'uninitialized' | 'locked' | 'unlocked';

type UnlockKeyFormat = 'none' | 'legacy' | 'password';

/**
 * Electron API interface exposed to the renderer process
 */
interface ElectronAPI {
  // Authentication operations
  auth: {
    getStatus: () => Promise<AuthStatus>;
    getUnlockKeyFormat: () => Promise<UnlockKeyFormat>;
    setup: (appPassword: string) => Promise<void>;
    setupWithoutSessionLock: () => Promise<void>;
    setupWithOsUnlock: (reason: string) => Promise<void>;
    isSessionLockDisabled: () => Promise<boolean>;
    unlock: (appPassword?: string) => Promise<void>;
    lock: () => Promise<void>;
    migrateToAppPassword: (appPassword: string) => Promise<void>;
    changeAppPassword: (newPassword: string) => Promise<void>;
    getOsUnlockState: () => Promise<{ supported: boolean; enabled: boolean }>;
    enableOsUnlock: () => Promise<void>;
    disableOsUnlock: () => Promise<void>;
    unlockWithOs: (reason: string) => Promise<void>;
  };

  // Patient operations
  patients: {
    listPage: (query: PatientListQuery) => Promise<PatientListPageResult>;
    getById: (id: number) => Promise<Patient | undefined>;
    create: (patient: CreatePatientInput) => Promise<Patient>;
    update: (id: number, patient: UpdatePatientInput) => Promise<Patient>;
    delete: (id: number) => Promise<boolean>;
  };

  // Billing operations
  billing: {
    create: (session: CreateBillingSessionInput) => Promise<BillingSession>;
    getById: (id: number) => Promise<(BillingSession & { patient: Patient }) | undefined>;
    getByPatient: (patientId: number) => Promise<BillingSession[]>;
    listMonthlyRevenuePage: (
      query: MonthlyRevenueListQuery
    ) => Promise<MonthlyRevenueListPageResult>;
    listPage: (query: BillingSessionListQuery) => Promise<BillingSessionListPageResult>;
    update: (id: number, session: UpdateBillingSessionInput) => Promise<BillingSession>;
    delete: (id: number) => Promise<boolean>;
  };

  // PDF operations
  pdf: {
    generate: (billingInfo: BillingInfo, useLatex?: boolean) => Promise<PDFGenerationResult>;
    save: (
      sourcePath: string,
      invoiceData?: CreateInvoiceInput,
      existingInvoiceId?: number,
      quoteData?: CreateQuoteInput,
      existingQuoteId?: number
    ) => Promise<FileOperationResult>;
  };

  // Practitioner operations
  practitioner: {
    get: () => Promise<Practitioner | undefined>;
    update: (
      practitioner: UpdatePractitionerInput,
      signatureData?: string,
      originalSignatureData?: string
    ) => Promise<Practitioner>;
    getSignature: () => Promise<string | null>;
    getOriginalSignature: () => Promise<string | null>;
  };

  // Invoice operations
  invoices: {
    listPage: (query: InvoiceListQuery) => Promise<InvoiceListPageResult>;
    getById: (id: number) => Promise<Invoice | undefined>;
    update: (id: number, invoice: UpdateInvoiceInput) => Promise<Invoice>;
    delete: (id: number) => Promise<boolean>;
    regenerate: (invoiceId: number) => Promise<PDFGenerationResult>;
    getNextIdentifier: () => Promise<string>;
  };

  // Quote operations
  quotes: {
    listPage: (query: QuoteListQuery) => Promise<QuoteListPageResult>;
    getById: (id: number) => Promise<Quote | undefined>;
    update: (id: number, quote: UpdateQuoteInput) => Promise<Quote>;
    delete: (id: number) => Promise<boolean>;
    regenerate: (quoteId: number) => Promise<PDFGenerationResult>;
    getNextIdentifier: () => Promise<string>;
  };

  // Data export/import operations
  data: {
    export: () => Promise<FileOperationResult>;
    import: () => Promise<FileOperationResult>;
    exportEncrypted: (password: string) => Promise<FileOperationResult>;
    importEncrypted: (password: string) => Promise<FileOperationResult>;
    exportMonthlyRevenueByMonths: (
      request: string[] | { monthKeys: string[]; patientQuery?: string }
    ) => Promise<FileOperationResult>;
    getInvoiceFolder: () => Promise<InvoiceFolderGetResult>;
    chooseInvoiceFolder: () => Promise<InvoiceFolderChooseResult>;
    importInvoiceFolder: () => Promise<InvoiceFolderImportResult>;
  };

  // Shell operations
  shell: {
    showItemInFolder: (filePath: string) => Promise<void>;
    focusMainWindow: () => Promise<void>;
  };

  // GDPR operations
  gdpr: {
    exportPatientData: (patientId: number) => Promise<FileOperationResult>;
    deletePatientData: (patientId: number) => Promise<{ success: boolean; error?: string }>;
    getAuditLog: (filters?: AuditLogFilters) => Promise<AuditLogEntry[]>;
    getAuditLogCount: (filters?: AuditLogFilters) => Promise<number>;
    getRetentionSettings: () => Promise<RetentionSettings>;
    updateRetentionSettings: (
      settings: RetentionSettings
    ) => Promise<{ success: boolean; error?: string }>;
    getRetentionPreview: () => Promise<RetentionPreview>;
    applyRetention: () => Promise<{ success: boolean; error?: string; purgedLogs?: number }>;
    getDpia: () => Promise<DpiaData | null>;
    saveDpia: (data: DpiaData) => Promise<{ success: boolean; error?: string }>;
    getRopa: () => Promise<RopaData | null>;
    saveRopa: (data: RopaData) => Promise<{ success: boolean; error?: string }>;
  };

  // Lifecycle events
  onDbReady: (callback: () => void) => () => void;
  /** Main cleared keys (sleep / screen lock); refresh auth UI. */
  onSessionLocked: (callback: () => void) => () => void;
  /** Main pushed new status after unlock / lock / setup (reliable UI sync). */
  onAuthStatusChanged: (callback: (status: AuthStatus) => void) => () => void;

  // Doctolib import operations
  doctolib: {
    importPatients: () => Promise<ImportResult>;
    importAppointments: () => Promise<ImportResult>;
    keepMissingAppointments: (
      ids: readonly number[]
    ) => Promise<{ success: boolean; kept?: number; error?: string }>;
    processPatient: (
      patient: Patient,
      existingPatientId: number | null,
      shouldMerge: boolean
    ) => Promise<ImportResult>;
    cleanupImport: (options?: {
      deletePatients?: boolean;
      deleteAppointments?: boolean;
      deleteInvoices?: boolean;
      deleteQuotes?: boolean;
    }) => Promise<{
      success: boolean;
      deletedPatients: number;
      deletedAppointments: number;
      deletedInvoices: number;
      deletedQuotes: number;
      error?: string;
    }>;
  };

  // Email operations
  email: {
    getConfig: () => Promise<
      EmailConfigStatus & {
        oauthConfigured?: boolean;
        useGmailSignature?: boolean;
        customSignature?: string;
      }
    >;
    setUseGmailSignature: (use: boolean) => Promise<{ success: boolean }>;
    setCustomSignature: (signature: string) => Promise<{ success: boolean }>;
    getTemplates: () => Promise<EmailTemplates>;
    saveTemplates: (templates: EmailTemplates) => Promise<{ success: boolean }>;
    connect: (
      input: ConnectEmailInput
    ) => Promise<{ success: boolean; email?: string; error?: string }>;
    disconnect: () => Promise<{ success: boolean; error?: string }>;
    test: () => Promise<EmailResult>;
    send: (input: SendEmailInput) => Promise<EmailResult>;
  };

  calendarSync: {
    getStatus: () => Promise<CalendarSyncStatus>;
    saveConfig: (config: CalendarSyncConfig) => Promise<CalendarSyncStatus>;
    syncAppointment: (appointmentId: number) => Promise<CalendarSyncResult>;
    syncUpcoming: () => Promise<CalendarSyncResult>;
  };

  sync: {
    getStatus: () => Promise<SyncStatus>;
    saveConfig: (config: SyncConfig) => Promise<SyncStatus>;
    trigger: () => Promise<TriggerSyncResult>;
  };

  reminders: {
    listRules: () => Promise<ReminderRule[]>;
    processDue: () => Promise<ReminderProcessingResult>;
    ensureDefaults: () => Promise<ReminderRule[]>;
    updateRule: (id: number, input: UpdateReminderRuleInput) => Promise<ReminderRule>;
  };

  commercial: {
    getSnapshot: () => Promise<CommercialAccessSnapshot>;
    setSnapshot: (snapshot: CommercialAccessSnapshot) => Promise<CommercialAccessSnapshot>;
  };
}

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
const electronAPI: ElectronAPI = {
  // Authentication operations
  auth: {
    getStatus: () => ipcRenderer.invoke('auth:getStatus'),
    getUnlockKeyFormat: () => ipcRenderer.invoke('auth:getUnlockKeyFormat'),
    setup: (appPassword: string) => ipcRenderer.invoke('auth:setup', appPassword),
    setupWithoutSessionLock: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_SETUP_WITHOUT_SESSION_LOCK),
    setupWithOsUnlock: (reason: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.AUTH_SETUP_WITH_OS_UNLOCK, reason),
    isSessionLockDisabled: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_IS_SESSION_LOCK_DISABLED),
    unlock: (appPassword?: string) => ipcRenderer.invoke('auth:unlock', appPassword),
    lock: () => ipcRenderer.invoke('auth:lock'),
    migrateToAppPassword: (appPassword: string) =>
      ipcRenderer.invoke('auth:migrateAppPassword', appPassword),
    changeAppPassword: (newPassword: string) =>
      ipcRenderer.invoke('auth:changeAppPassword', newPassword),
    getOsUnlockState: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_GET_OS_UNLOCK_STATE),
    enableOsUnlock: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_ENABLE_OS_UNLOCK),
    disableOsUnlock: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_DISABLE_OS_UNLOCK),
    unlockWithOs: (reason: string) => ipcRenderer.invoke(IPC_CHANNELS.AUTH_UNLOCK_WITH_OS, reason),
  },

  // Patient operations
  patients: {
    listPage: (query: PatientListQuery) =>
      ipcRenderer.invoke(IPC_CHANNELS.PATIENTS_LIST_PAGE, query),
    getById: (id: number) => ipcRenderer.invoke('patients:getById', id),
    create: (patient: CreatePatientInput) => ipcRenderer.invoke('patients:create', patient),
    update: (id: number, patient: UpdatePatientInput) =>
      ipcRenderer.invoke('patients:update', id, patient),
    delete: (id: number) => ipcRenderer.invoke('patients:delete', id),
  },

  // Billing operations
  billing: {
    create: (session: CreateBillingSessionInput) => ipcRenderer.invoke('billing:create', session),
    getById: (id: number) => ipcRenderer.invoke('billing:getById', id),
    getByPatient: (patientId: number) => ipcRenderer.invoke('billing:getByPatient', patientId),
    listPage: (query: BillingSessionListQuery) =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_LIST_PAGE, query),
    listMonthlyRevenuePage: (query: MonthlyRevenueListQuery) =>
      ipcRenderer.invoke(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, query),
    update: (id: number, session: UpdateBillingSessionInput) =>
      ipcRenderer.invoke('billing:update', id, session),
    delete: (id: number) => ipcRenderer.invoke('billing:delete', id),
  },

  // PDF operations
  pdf: {
    generate: (billingInfo: BillingInfo, useLatex?: boolean) =>
      ipcRenderer.invoke('pdf:generate', billingInfo, useLatex),
    save: (
      sourcePath: string,
      invoiceData?: CreateInvoiceInput,
      existingInvoiceId?: number,
      quoteData?: CreateQuoteInput,
      existingQuoteId?: number
    ) =>
      ipcRenderer.invoke(
        'pdf:save',
        sourcePath,
        invoiceData,
        existingInvoiceId,
        quoteData,
        existingQuoteId
      ),
  },

  // Practitioner operations
  practitioner: {
    get: () => ipcRenderer.invoke('practitioner:get'),
    update: (
      practitioner: UpdatePractitionerInput,
      signatureData?: string,
      originalSignatureData?: string
    ) =>
      ipcRenderer.invoke('practitioner:update', practitioner, signatureData, originalSignatureData),
    getSignature: () => ipcRenderer.invoke('practitioner:getSignature'),
    getOriginalSignature: () =>
      ipcRenderer.invoke(IPC_CHANNELS.PRACTITIONER_GET_SIGNATURE_ORIGINAL),
  },

  // Invoice operations
  invoices: {
    listPage: (query: InvoiceListQuery) =>
      ipcRenderer.invoke(IPC_CHANNELS.INVOICES_LIST_PAGE, query),
    getById: (id: number) => ipcRenderer.invoke('invoices:getById', id),
    update: (id: number, invoice: UpdateInvoiceInput) =>
      ipcRenderer.invoke('invoices:update', id, invoice),
    delete: (id: number) => ipcRenderer.invoke('invoices:delete', id),
    regenerate: (invoiceId: number) => ipcRenderer.invoke('invoices:regenerate', invoiceId),
    getNextIdentifier: () => ipcRenderer.invoke('invoices:getNextIdentifier'),
  },

  // Quote operations
  quotes: {
    listPage: (query: QuoteListQuery) => ipcRenderer.invoke(IPC_CHANNELS.QUOTES_LIST_PAGE, query),
    getById: (id: number) => ipcRenderer.invoke('quotes:getById', id),
    update: (id: number, quote: UpdateQuoteInput) => ipcRenderer.invoke('quotes:update', id, quote),
    delete: (id: number) => ipcRenderer.invoke('quotes:delete', id),
    regenerate: (quoteId: number) => ipcRenderer.invoke('quotes:regenerate', quoteId),
    getNextIdentifier: () => ipcRenderer.invoke('quotes:getNextIdentifier'),
  },

  // Data export/import operations
  data: {
    export: () => ipcRenderer.invoke('data:export'),
    import: () => ipcRenderer.invoke('data:import'),
    exportEncrypted: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DATA_EXPORT_ENCRYPTED, password),
    importEncrypted: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DATA_IMPORT_ENCRYPTED, password),
    exportMonthlyRevenueByMonths: (
      request: string[] | { monthKeys: string[]; patientQuery?: string }
    ) => ipcRenderer.invoke('data:exportMonthlyRevenueByMonths', request),
    getInvoiceFolder: () => ipcRenderer.invoke(IPC_CHANNELS.INVOICE_FOLDER_GET),
    chooseInvoiceFolder: () => ipcRenderer.invoke(IPC_CHANNELS.INVOICE_FOLDER_CHOOSE),
    importInvoiceFolder: () => ipcRenderer.invoke(IPC_CHANNELS.INVOICE_FOLDER_IMPORT),
  },

  // GDPR operations
  gdpr: {
    exportPatientData: (patientId: number) =>
      ipcRenderer.invoke('gdpr:exportPatientData', patientId),
    deletePatientData: (patientId: number) =>
      ipcRenderer.invoke('gdpr:deletePatientData', patientId),
    getAuditLog: (filters?: AuditLogFilters) => ipcRenderer.invoke('gdpr:getAuditLog', filters),
    getAuditLogCount: (filters?: AuditLogFilters) =>
      ipcRenderer.invoke('gdpr:getAuditLogCount', filters),
    getRetentionSettings: () => ipcRenderer.invoke('gdpr:getRetentionSettings'),
    updateRetentionSettings: (settings: RetentionSettings) =>
      ipcRenderer.invoke('gdpr:updateRetentionSettings', settings),
    getRetentionPreview: () => ipcRenderer.invoke('gdpr:getRetentionPreview'),
    applyRetention: () => ipcRenderer.invoke('gdpr:applyRetention'),
    getDpia: () => ipcRenderer.invoke('gdpr:getDpia'),
    saveDpia: (data: DpiaData) => ipcRenderer.invoke('gdpr:saveDpia', data),
    getRopa: () => ipcRenderer.invoke('gdpr:getRopa'),
    saveRopa: (data: RopaData) => ipcRenderer.invoke('gdpr:saveRopa', data),
  },

  // Doctolib import operations
  doctolib: {
    importPatients: () => ipcRenderer.invoke('doctolib:importPatients'),
    importAppointments: () => ipcRenderer.invoke('doctolib:importAppointments'),
    keepMissingAppointments: (ids: readonly number[]) =>
      ipcRenderer.invoke('doctolib:keepMissingAppointments', ids),
    processPatient: (patient: Patient, existingPatientId: number | null, shouldMerge: boolean) =>
      ipcRenderer.invoke('doctolib:processPatient', patient, existingPatientId, shouldMerge),
    cleanupImport: (options?: {
      deletePatients?: boolean;
      deleteAppointments?: boolean;
      deleteInvoices?: boolean;
      deleteQuotes?: boolean;
    }) => ipcRenderer.invoke('doctolib:cleanupImport', options),
  },

  // Shell operations
  shell: {
    showItemInFolder: (filePath: string) => ipcRenderer.invoke('shell:showItemInFolder', filePath),
    focusMainWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_FOCUS_MAIN),
  },

  // Email operations
  email: {
    getConfig: () => ipcRenderer.invoke('email:getConfig'),
    setUseGmailSignature: (use: boolean) => ipcRenderer.invoke('email:setUseGmailSignature', use),
    setCustomSignature: (signature: string) =>
      ipcRenderer.invoke('email:setCustomSignature', signature),
    getTemplates: () => ipcRenderer.invoke('email:getTemplates'),
    saveTemplates: (templates: EmailTemplates) =>
      ipcRenderer.invoke('email:saveTemplates', templates),
    connect: (input: ConnectEmailInput) => ipcRenderer.invoke('email:connect', input),
    disconnect: () => ipcRenderer.invoke('email:disconnect'),
    test: () => ipcRenderer.invoke('email:test'),
    send: (input: SendEmailInput) => ipcRenderer.invoke('email:send', input),
  },

  calendarSync: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC_GET_STATUS),
    saveConfig: (config: CalendarSyncConfig) =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC_SAVE_CONFIG, config),
    syncAppointment: (appointmentId: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC_APPOINTMENT, appointmentId),
    syncUpcoming: () => ipcRenderer.invoke(IPC_CHANNELS.CALENDAR_SYNC_UPCOMING),
  },

  sync: {
    getStatus: () => ipcRenderer.invoke('sync:getStatus'),
    saveConfig: (config: SyncConfig) => ipcRenderer.invoke('sync:saveConfig', config),
    trigger: () => ipcRenderer.invoke('sync:trigger'),
  },

  reminders: {
    listRules: () => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_LIST_RULES),
    processDue: () => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_PROCESS_DUE),
    ensureDefaults: () => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_ENSURE_DEFAULTS),
    updateRule: (id: number, input: UpdateReminderRuleInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_UPDATE_RULE, id, input),
  },

  commercial: {
    getSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.COMMERCIAL_GET_SNAPSHOT),
    setSnapshot: (snapshot: CommercialAccessSnapshot) =>
      ipcRenderer.invoke(IPC_CHANNELS.COMMERCIAL_SET_SNAPSHOT, snapshot),
  },

  // Lifecycle events
  onDbReady: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('db:ready', listener);
    return () => ipcRenderer.removeListener('db:ready', listener);
  },
  onSessionLocked: (callback: () => void) => {
    const listener = (): void => {
      try {
        callback();
      } catch (error) {
        console.error('electronAPI.onSessionLocked callback failed', error);
      }
    };
    ipcRenderer.on(IPC_CHANNELS.AUTH_SESSION_LOCKED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AUTH_SESSION_LOCKED, listener);
  },
  onAuthStatusChanged: (callback: (status: AuthStatus) => void) => {
    const listener = (_e: unknown, status: AuthStatus): void => {
      try {
        callback(status);
      } catch (error) {
        console.error('electronAPI.onAuthStatusChanged callback failed', error);
      }
    };
    ipcRenderer.on(IPC_CHANNELS.AUTH_STATUS_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AUTH_STATUS_CHANGED, listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

/**
 * Type declaration for TypeScript - makes electronAPI available on window
 */
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
