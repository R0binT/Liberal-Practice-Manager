import { ViewName } from '../../../shared/types/common';
import * as pathUtils from '../path-utils';
import { getRouteTitleKey } from '../route-title';

describe('getRouteTitleKey', () => {
  it('returns the navigation key for every routed view', () => {
    expect(getRouteTitleKey('/patients')).toBe('navigation.patients');
    expect(getRouteTitleKey('/patients/3')).toBe('navigation.patients');
    expect(getRouteTitleKey('/appointments')).toBe('navigation.appointments');
    expect(getRouteTitleKey('/billing')).toBe('navigation.billing');
    expect(getRouteTitleKey('/invoice-history')).toBe('navigation.invoiceHistory');
    expect(getRouteTitleKey('/monthly-revenue')).toBe('navigation.monthlyRevenue');
    expect(getRouteTitleKey('/quotes')).toBe('navigation.quotes');
    expect(getRouteTitleKey('/quotes-history')).toBe('navigation.quotesHistory');
    expect(getRouteTitleKey('/practitioner')).toBe('navigation.profile');
    expect(getRouteTitleKey('/email-config')).toBe('navigation.emailConfig');
    expect(getRouteTitleKey('/settings')).toBe('navigation.settings');
    expect(getRouteTitleKey('/security')).toBe('navigation.security');
    expect(getRouteTitleKey('/backup-restore')).toBe('navigation.backupRestore');
    expect(getRouteTitleKey('/gdpr')).toBe('navigation.gdpr');
    expect(getRouteTitleKey('/unknown')).toBe('navigation.patients');
  });

  it('falls back when the view has no title case', () => {
    const spy = jest.spyOn(pathUtils, 'pathToView').mockReturnValue(ViewName.PATIENT_FORM);
    expect(getRouteTitleKey('/patients')).toBe('navigation.patients');
    spy.mockRestore();
  });
});
