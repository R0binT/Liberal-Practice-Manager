/**
 * Preload script - exposes safe IPC methods to the renderer process
 * See: https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
 */

import { contextBridge, ipcRenderer } from 'electron';

import type {
  Patient,
  BillingSession,
  Practitioner,
  Invoice,
  Quote,
  CreatePatientInput,
  UpdatePatientInput,
  CreateBillingSessionInput,
  UpdateBillingSessionInput,
  CreateInvoiceInput,
  UpdateInvoiceInput,
  CreateQuoteInput,
  UpdateQuoteInput,
  UpdatePractitionerInput,
  FileOperationResult,
  ImportResult,
  EmailConfigStatus,
  SendEmailInput,
  EmailResult,
} from '../shared/types';
import type {
  AuditLogEntry,
  AuditLogFilters,
  RetentionSettings,
  RetentionPreview,
  DpiaData,
  RopaData,
} from '../shared/types/gdpr';
import type { BillingInfo, PDFGenerationResult } from '../shared/types/pdf';

/**
 * Electron API interface exposed to the renderer process
 */
interface ElectronAPI {
  // Patient operations
  patients: {
    getAll: () => Promise<Patient[]>;
    getById: (id: number) => Promise<Patient | undefined>;
    create: (patient: CreatePatientInput) => Promise<Patient>;
    update: (id: number, patient: UpdatePatientInput) => Promise<Patient>;
    delete: (id: number) => Promise<boolean>;
  };

  // Billing operations
  billing: {
    create: (session: CreateBillingSessionInput) => Promise<BillingSession>;
    getByPatient: (patientId: number) => Promise<BillingSession[]>;
    getAll: () => Promise<(BillingSession & { patient: Patient })[]>;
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
      signatureData?: string
    ) => Promise<Practitioner>;
    getSignature: () => Promise<string | null>;
  };

  // Invoice operations
  invoices: {
    getAll: () => Promise<Invoice[]>;
    getById: (id: number) => Promise<Invoice | undefined>;
    update: (id: number, invoice: UpdateInvoiceInput) => Promise<Invoice>;
    delete: (id: number) => Promise<boolean>;
    regenerate: (invoiceId: number) => Promise<PDFGenerationResult>;
    getNextIdentifier: () => Promise<string>;
  };

  // Quote operations
  quotes: {
    getAll: () => Promise<Quote[]>;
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
    exportMonthlyRevenue: (invoiceIds: number[]) => Promise<FileOperationResult>;
    exportMonthlyRevenueByMonths: (monthKeys: string[]) => Promise<FileOperationResult>;
  };

  // Shell operations
  shell: {
    showItemInFolder: (filePath: string) => Promise<void>;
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

  // Doctolib import operations
  doctolib: {
    importPatients: () => Promise<ImportResult>;
    importAppointments: () => Promise<ImportResult>;
    processPatient: (
      patient: Patient,
      existingPatientId: number | null,
      shouldMerge: boolean
    ) => Promise<ImportResult>;
  };

  // Email operations
  email: {
    getConfig: () => Promise<EmailConfigStatus & { oauthConfigured?: boolean }>;
    connect: () => Promise<{ success: boolean; email?: string; error?: string }>;
    disconnect: () => Promise<{ success: boolean; error?: string }>;
    test: () => Promise<EmailResult>;
    send: (input: SendEmailInput) => Promise<EmailResult>;
  };
}

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
const electronAPI: ElectronAPI = {
  // Patient operations
  patients: {
    getAll: () => ipcRenderer.invoke('patients:getAll'),
    getById: (id: number) => ipcRenderer.invoke('patients:getById', id),
    create: (patient: CreatePatientInput) => ipcRenderer.invoke('patients:create', patient),
    update: (id: number, patient: UpdatePatientInput) =>
      ipcRenderer.invoke('patients:update', id, patient),
    delete: (id: number) => ipcRenderer.invoke('patients:delete', id),
  },

  // Billing operations
  billing: {
    create: (session: CreateBillingSessionInput) => ipcRenderer.invoke('billing:create', session),
    getByPatient: (patientId: number) => ipcRenderer.invoke('billing:getByPatient', patientId),
    getAll: () => ipcRenderer.invoke('billing:getAll'),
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
    update: (practitioner: UpdatePractitionerInput, signatureData?: string) =>
      ipcRenderer.invoke('practitioner:update', practitioner, signatureData),
    getSignature: () => ipcRenderer.invoke('practitioner:getSignature'),
  },

  // Invoice operations
  invoices: {
    getAll: () => ipcRenderer.invoke('invoices:getAll'),
    getById: (id: number) => ipcRenderer.invoke('invoices:getById', id),
    update: (id: number, invoice: UpdateInvoiceInput) =>
      ipcRenderer.invoke('invoices:update', id, invoice),
    delete: (id: number) => ipcRenderer.invoke('invoices:delete', id),
    regenerate: (invoiceId: number) => ipcRenderer.invoke('invoices:regenerate', invoiceId),
    getNextIdentifier: () => ipcRenderer.invoke('invoices:getNextIdentifier'),
  },

  // Quote operations
  quotes: {
    getAll: () => ipcRenderer.invoke('quotes:getAll'),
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
    exportMonthlyRevenue: (invoiceIds: number[]) =>
      ipcRenderer.invoke('data:exportMonthlyRevenue', invoiceIds),
    exportMonthlyRevenueByMonths: (monthKeys: string[]) =>
      ipcRenderer.invoke('data:exportMonthlyRevenueByMonths', monthKeys),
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
    processPatient: (patient: Patient, existingPatientId: number | null, shouldMerge: boolean) =>
      ipcRenderer.invoke('doctolib:processPatient', patient, existingPatientId, shouldMerge),
  },

  // Shell operations
  shell: {
    showItemInFolder: (filePath: string) => ipcRenderer.invoke('shell:showItemInFolder', filePath),
  },

  // Email operations
  email: {
    getConfig: () => ipcRenderer.invoke('email:getConfig'),
    connect: () => ipcRenderer.invoke('email:connect'),
    disconnect: () => ipcRenderer.invoke('email:disconnect'),
    test: () => ipcRenderer.invoke('email:test'),
    send: (input: SendEmailInput) => ipcRenderer.invoke('email:send', input),
  },

  // Lifecycle events
  onDbReady: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('db:ready', listener);
    return () => ipcRenderer.removeListener('db:ready', listener);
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
