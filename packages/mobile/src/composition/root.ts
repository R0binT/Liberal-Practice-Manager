import type { AuditPort, CalendarSyncPort } from '@practice-manager/application';
import {
  BillingUseCases,
  DataBackupUseCases,
  InvoiceUseCases,
  PatientUseCases,
  PractitionerUseCases,
  QuoteUseCases,
} from '@practice-manager/application';

import { MobileSqlitePersistence } from '@/adapters/persistence/mobile-sqlite-persistence';

const mobileAuditPort: AuditPort = {
  log: (): void => undefined,
};

const mobileNoopCalendarSyncPort: CalendarSyncPort = {
  syncAfterAppointmentMutation: async (): Promise<void> => undefined,
};

let persistence: MobileSqlitePersistence | null = null;
let patientUseCases: PatientUseCases | null = null;
let invoiceUseCases: InvoiceUseCases | null = null;
let quoteUseCases: QuoteUseCases | null = null;
let dataBackupUseCases: DataBackupUseCases | null = null;
let billingUseCases: BillingUseCases | null = null;
let practitionerUseCases: PractitionerUseCases | null = null;
let initPromise: Promise<PatientUseCases> | null = null;

/**
 * Lazily opens SQLite, runs schema migrations, and returns shared {@link PatientUseCases}.
 */
export const getPatientUseCases = async (): Promise<PatientUseCases> => {
  if (patientUseCases != null) {
    return patientUseCases;
  }
  if (initPromise == null) {
    initPromise = (async (): Promise<PatientUseCases> => {
      try {
        const nextPersistence = new MobileSqlitePersistence();
        await nextPersistence.ensureInitialized();
        persistence = nextPersistence;
        patientUseCases = new PatientUseCases(persistence, mobileAuditPort);
        invoiceUseCases = new InvoiceUseCases(persistence, mobileAuditPort);
        quoteUseCases = new QuoteUseCases(persistence, mobileAuditPort);
        dataBackupUseCases = new DataBackupUseCases(persistence, mobileAuditPort);
        billingUseCases = new BillingUseCases(
          persistence,
          mobileAuditPort,
          mobileNoopCalendarSyncPort
        );
        practitionerUseCases = new PractitionerUseCases(persistence, mobileAuditPort);
        return patientUseCases;
      } catch (error) {
        persistence = null;
        patientUseCases = null;
        invoiceUseCases = null;
        quoteUseCases = null;
        dataBackupUseCases = null;
        billingUseCases = null;
        practitionerUseCases = null;
        initPromise = null;
        throw error;
      }
    })();
  }
  return initPromise;
};

export const getInvoiceUseCases = async (): Promise<InvoiceUseCases> => {
  await getPatientUseCases();
  if (invoiceUseCases == null) {
    throw new Error('Mobile invoice use cases not initialized');
  }
  return invoiceUseCases;
};

export const getQuoteUseCases = async (): Promise<QuoteUseCases> => {
  await getPatientUseCases();
  if (quoteUseCases == null) {
    throw new Error('Mobile quote use cases not initialized');
  }
  return quoteUseCases;
};

export const getDataBackupUseCases = async (): Promise<DataBackupUseCases> => {
  await getPatientUseCases();
  if (dataBackupUseCases == null) {
    throw new Error('Mobile data backup use cases not initialized');
  }
  return dataBackupUseCases;
};

export const getBillingUseCases = async (): Promise<BillingUseCases> => {
  await getPatientUseCases();
  if (billingUseCases == null) {
    throw new Error('Mobile billing use cases not initialized');
  }
  return billingUseCases;
};

export const getPractitionerUseCases = async (): Promise<PractitionerUseCases> => {
  await getPatientUseCases();
  if (practitionerUseCases == null) {
    throw new Error('Mobile practitioner use cases not initialized');
  }
  return practitionerUseCases;
};

export const getMobilePersistence = async (): Promise<MobileSqlitePersistence> => {
  await getPatientUseCases();
  if (persistence == null) {
    throw new Error('Mobile persistence not initialized');
  }
  return persistence;
};

/**
 * For tests or rare teardown; normal app lifetime keeps the DB open.
 */
export const resetMobilePersistenceForTests = async (): Promise<void> => {
  if (persistence != null) {
    await persistence.close();
  }
  persistence = null;
  patientUseCases = null;
  invoiceUseCases = null;
  quoteUseCases = null;
  dataBackupUseCases = null;
  billingUseCases = null;
  practitionerUseCases = null;
  initPromise = null;
};
