import {
  DOCTOLIB_CLEANUP_DELETE_SQL,
  cleanupPreservesPractitionerProfile,
  planDoctolibCleanup,
} from '../doctolib-cleanup-plan';

describe('planDoctolibCleanup', () => {
  it('deletes only the selected category', () => {
    expect(
      planDoctolibCleanup({
        deletePatients: false,
        deleteAppointments: true,
        deleteInvoices: false,
        deleteQuotes: false,
      })
    ).toEqual({
      deletePatients: false,
      deleteAppointments: true,
      deleteInvoices: false,
      deleteQuotes: false,
    });
  });

  it('deletes appointments with patients, and leaves invoices and quotes', () => {
    expect(
      planDoctolibCleanup({
        deletePatients: true,
        deleteAppointments: false,
        deleteInvoices: false,
        deleteQuotes: false,
      })
    ).toEqual({
      deletePatients: true,
      deleteAppointments: true,
      deleteInvoices: false,
      deleteQuotes: false,
    });
  });

  it('never deletes the practitioner profile', () => {
    expect(cleanupPreservesPractitionerProfile(Object.values(DOCTOLIB_CLEANUP_DELETE_SQL))).toBe(
      true
    );
  });

  it('keeps appointments selected when patients are also selected', () => {
    expect(
      planDoctolibCleanup({
        deletePatients: true,
        deleteAppointments: true,
        deleteInvoices: true,
        deleteQuotes: false,
      })
    ).toEqual({
      deletePatients: true,
      deleteAppointments: true,
      deleteInvoices: true,
      deleteQuotes: false,
    });
  });

  it('rejects statements that touch the practitioner profile', () => {
    expect(cleanupPreservesPractitionerProfile([])).toBe(true);
    expect(cleanupPreservesPractitionerProfile(['DELETE FROM Practitioner'])).toBe(false);
    expect(
      cleanupPreservesPractitionerProfile([
        'DELETE FROM patients',
        'delete from practitioner_profile',
      ])
    ).toBe(false);
  });

  it('does not delete patients when only invoices and quotes are selected', () => {
    expect(
      planDoctolibCleanup({
        deletePatients: false,
        deleteAppointments: false,
        deleteInvoices: true,
        deleteQuotes: true,
      })
    ).toEqual({
      deletePatients: false,
      deleteAppointments: false,
      deleteInvoices: true,
      deleteQuotes: true,
    });
  });
});
