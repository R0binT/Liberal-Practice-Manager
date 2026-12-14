export {
  exportFullSnapshot,
  importDesktopBackupJson,
  importFullSnapshot,
  parseDesktopBackupJson,
} from './data-backup-gateway';
export {
  createBillingSession,
  deleteBillingSession,
  getBillingSessionById,
  listBillingSessionsPage,
  listMonthlyRevenuePage,
  updateBillingSession,
} from './billing-gateway';
export { getInvoiceById, listInvoicesPage } from './invoices-gateway';
export { getPractitioner, updatePractitioner } from './practitioner-gateway';
export {
  createPatient,
  deletePatientGdprCompliant,
  getPatientById,
  listPatientsPage,
  updatePatient,
} from './patients-gateway';
export { getQuoteById, listQuotesPage } from './quotes-gateway';
export {
  getMobileSyncStatus,
  isMobileBackendSyncFeatureEnabled,
  runMobileSyncHandshake,
  saveMobileSyncConfig,
} from './sync-gateway';
export {
  getBillingUseCases,
  getDataBackupUseCases,
  getInvoiceUseCases,
  getPatientUseCases,
  getPractitionerUseCases,
  getQuoteUseCases,
  resetMobilePersistenceForTests,
} from '@/composition/root';
