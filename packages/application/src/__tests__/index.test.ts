import {
  BillingUseCases,
  DataBackupUseCases,
  EmailPatientContactUseCases,
  EmailPreferencesUseCases,
  GdprUseCases,
  InvoiceUseCases,
  MonthlyRevenueExportUseCases,
  PatientUseCases,
  PractitionerUseCases,
  QuoteUseCases,
  ReminderUseCases,
  collectAllBillingSessionsWithPatient,
  collectAllInvoices,
  collectAllPatients,
  collectAllQuotes,
} from '../index';

describe('application barrel', () => {
  test('re-exports runtime use cases and collectors', () => {
    const runtimeExports = [
      BillingUseCases,
      DataBackupUseCases,
      EmailPatientContactUseCases,
      EmailPreferencesUseCases,
      GdprUseCases,
      InvoiceUseCases,
      MonthlyRevenueExportUseCases,
      PatientUseCases,
      PractitionerUseCases,
      QuoteUseCases,
      ReminderUseCases,
      collectAllPatients,
      collectAllBillingSessionsWithPatient,
      collectAllInvoices,
      collectAllQuotes,
    ];
    for (const runtimeExport of runtimeExports) {
      expect(typeof runtimeExport).toBe('function');
    }
  });
});
