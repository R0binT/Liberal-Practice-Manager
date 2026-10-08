import * as importAdapters from '../index';

describe('import adapters barrel', () => {
  it('exposes doctolib and appointment matching helpers', () => {
    expect(typeof importAdapters.importPatientsFromCSV).toBe('function');
    expect(typeof importAdapters.importAppointmentsFromCSV).toBe('function');
    expect(typeof importAdapters.getDoctolibAppointmentImportCutoffDate).toBe('function');
    expect(typeof importAdapters.isAppointmentDateInDoctolibImportWindow).toBe('function');
    expect(typeof importAdapters.detectCSVType).toBe('function');
    expect(typeof importAdapters.validateCSVType).toBe('function');
    expect(typeof importAdapters.getDoctolibImportPeriod).toBe('function');
    expect(typeof importAdapters.isDoctolibAppointmentRemovedInImport).toBe('function');
    expect(typeof importAdapters.isSessionMissingFromImport).toBe('function');
    expect(typeof importAdapters.matchImportedAppointment).toBe('function');
    expect(typeof importAdapters.pairUnmatchedMovedAppointments).toBe('function');
    expect(typeof importAdapters.rememberImportedAppointment).toBe('function');
  });
});
