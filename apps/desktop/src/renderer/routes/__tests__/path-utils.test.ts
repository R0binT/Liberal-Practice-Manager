import { ViewName } from '../../../shared/types/common';
import { APP_ROUTES, pathForView, pathToView } from '../path-utils';

describe('APP_ROUTES', () => {
  it('builds a patient detail path', () => {
    expect(APP_ROUTES.patientDetail(42)).toBe('/patients/42');
  });
});

describe('pathToView', () => {
  it('maps known paths, including trailing slashes and the patient detail id', () => {
    expect(pathToView('/patients')).toBe(ViewName.PATIENTS);
    expect(pathToView('/patients/')).toBe(ViewName.PATIENTS);
    expect(pathToView('/patients/15')).toBe(ViewName.PATIENT_DETAIL);
    expect(pathToView('/patients/15/')).toBe(ViewName.PATIENT_DETAIL);
    expect(pathToView(APP_ROUTES.appointments)).toBe(ViewName.APPOINTMENTS);
    expect(pathToView(APP_ROUTES.billing)).toBe(ViewName.BILLING);
    expect(pathToView(APP_ROUTES.quotes)).toBe(ViewName.QUOTES);
    expect(pathToView(APP_ROUTES.quotesHistory)).toBe(ViewName.QUOTES_HISTORY);
    expect(pathToView(APP_ROUTES.invoiceHistory)).toBe(ViewName.INVOICE_HISTORY);
    expect(pathToView(APP_ROUTES.monthlyRevenue)).toBe(ViewName.MONTHLY_REVENUE);
    expect(pathToView(APP_ROUTES.practitioner)).toBe(ViewName.PRACTITIONER);
    expect(pathToView(APP_ROUTES.emailConfig)).toBe(ViewName.EMAIL_CONFIG);
    expect(pathToView(APP_ROUTES.reminders)).toBe(ViewName.REMINDERS);
    expect(pathToView(APP_ROUTES.settings)).toBe(ViewName.SETTINGS);
    expect(pathToView(APP_ROUTES.security)).toBe(ViewName.SECURITY);
    expect(pathToView(APP_ROUTES.backupRestore)).toBe(ViewName.BACKUP_RESTORE);
    expect(pathToView(APP_ROUTES.gdpr)).toBe(ViewName.GDPR);
  });

  it('falls back to patients for unknown, empty, and non-numeric detail paths', () => {
    expect(pathToView('')).toBe(ViewName.PATIENTS);
    expect(pathToView('/')).toBe(ViewName.PATIENTS);
    expect(pathToView('///')).toBe(ViewName.PATIENTS);
    expect(pathToView('/patients/abc')).toBe(ViewName.PATIENTS);
    expect(pathToView('/unknown')).toBe(ViewName.PATIENTS);
  });
});

describe('pathForView', () => {
  it('returns the list path for every view, including views without their own route', () => {
    const expected: Record<ViewName, string> = {
      [ViewName.PATIENTS]: APP_ROUTES.patients,
      [ViewName.PATIENT_DETAIL]: APP_ROUTES.patients,
      [ViewName.PATIENT_FORM]: APP_ROUTES.patients,
      [ViewName.APPOINTMENTS]: APP_ROUTES.appointments,
      [ViewName.APPOINTMENT_FORM]: APP_ROUTES.patients,
      [ViewName.BILLING]: APP_ROUTES.billing,
      [ViewName.QUOTES]: APP_ROUTES.quotes,
      [ViewName.QUOTES_HISTORY]: APP_ROUTES.quotesHistory,
      [ViewName.INVOICE_HISTORY]: APP_ROUTES.invoiceHistory,
      [ViewName.MONTHLY_REVENUE]: APP_ROUTES.monthlyRevenue,
      [ViewName.PRACTITIONER]: APP_ROUTES.practitioner,
      [ViewName.EMAIL_CONFIG]: APP_ROUTES.emailConfig,
      [ViewName.REMINDERS]: APP_ROUTES.reminders,
      [ViewName.SETTINGS]: APP_ROUTES.settings,
      [ViewName.SECURITY]: APP_ROUTES.security,
      [ViewName.BACKUP_RESTORE]: APP_ROUTES.backupRestore,
      [ViewName.GDPR]: APP_ROUTES.gdpr,
    };
    for (const view of Object.values(ViewName)) {
      expect(pathForView(view)).toBe(expected[view]);
    }
  });
});
