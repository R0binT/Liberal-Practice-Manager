import type {
  BillingSession,
  Invoice,
  Patient,
  Quote,
} from '@practice-manager/shared';

import {
  collectAllBillingSessionsWithPatient,
  collectAllInvoices,
  collectAllPatients,
  collectAllQuotes,
} from '../lib/collect-paged-results';

const patient = (id: number): Patient => ({
  id,
  firstName: 'Ada',
  lastName: 'Lovelace',
});

const session = (id: number): BillingSession & { patient: Patient } => ({
  id,
  patientId: 1,
  date: '2026-04-01',
  duration: 30,
  price: 40,
  patient: patient(1),
});

const invoice = (id: number): Invoice => ({
  id,
  sessions: [],
  totalAmount: 10,
  totalDuration: 30,
  createdAt: '2026-04-01',
});

const quote = (id: number): Quote => ({
  id,
  sessions: [],
  totalAmount: 10,
  totalDuration: 30,
  createdAt: '2026-04-01',
});

describe('collect-paged-results', () => {
  test('collectAllPatients walks every page until the total is reached', () => {
    const first = patient(1);
    const second = patient(2);
    const listPage = jest
      .fn()
      .mockReturnValueOnce({ patients: [first], totalCount: 2 })
      .mockReturnValueOnce({ patients: [second], totalCount: 2 });
    const actual = collectAllPatients(
      listPage,
      { searchQuery: '', sortBy: 'lastname-asc' },
      1
    );
    expect(actual).toEqual([first, second]);
    expect(listPage).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 1, pageSize: 1 })
    );
  });

  test('collectAllPatients uses the default page size and stops on an empty page', () => {
    const listPage = jest.fn().mockReturnValue({ patients: [], totalCount: 4 });
    const actual = collectAllPatients(listPage, {
      searchQuery: 'ada',
      sortBy: 'lastname-asc',
    });
    expect(actual).toEqual([]);
    expect(listPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, pageSize: 100 })
    );
  });

  test('collectAllBillingSessionsWithPatient requests the next page', () => {
    const listPage = jest
      .fn()
      .mockReturnValueOnce({ sessions: [session(1)], totalCount: 2 })
      .mockReturnValueOnce({ sessions: [session(2)], totalCount: 2 });
    const actual = collectAllBillingSessionsWithPatient(
      listPage,
      { patientNameQuery: '', dateFrom: '', dateTo: '' },
      1
    );
    expect(actual).toHaveLength(2);
    expect(listPage).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 1 }));
  });

  test('collectAllBillingSessionsWithPatient stops when a page is empty', () => {
    const listPage = jest.fn().mockReturnValue({ sessions: [], totalCount: 3 });
    const actual = collectAllBillingSessionsWithPatient(listPage, {
      patientNameQuery: '',
      dateFrom: '',
      dateTo: '',
    });
    expect(actual).toEqual([]);
  });

  test('collectAllInvoices requests the next page', () => {
    const listPage = jest
      .fn()
      .mockReturnValueOnce({ invoices: [invoice(1)], totalCount: 2 })
      .mockReturnValueOnce({ invoices: [invoice(2)], totalCount: 2 });
    const actual = collectAllInvoices(
      listPage,
      { patientNameQuery: '', createdFrom: '', createdTo: '' },
      1
    );
    expect(actual.map(row => row.id)).toEqual([1, 2]);
    expect(listPage).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 1 }));
  });

  test('collectAllInvoices stops when a page is empty before the total', () => {
    const listPage = jest.fn().mockReturnValue({ invoices: [], totalCount: 5 });
    expect(
      collectAllInvoices(listPage, { patientNameQuery: '', createdFrom: '', createdTo: '' })
    ).toEqual([]);
  });

  test('collectAllQuotes requests the next page', () => {
    const listPage = jest
      .fn()
      .mockReturnValueOnce({ quotes: [quote(1)], totalCount: 2, patientNames: [] })
      .mockReturnValueOnce({ quotes: [quote(2)], totalCount: 2, patientNames: [] });
    const actual = collectAllQuotes(
      listPage,
      { patientNameQuery: '', createdFrom: '', createdTo: '' },
      1
    );
    expect(actual.map(row => row.id)).toEqual([1, 2]);
    expect(listPage).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 1 }));
  });

  test('collectAllQuotes stops when a page is empty before the total', () => {
    const listPage = jest.fn().mockReturnValue({
      quotes: [],
      totalCount: 5,
      patientNames: [],
    });
    expect(
      collectAllQuotes(listPage, { patientNameQuery: '', createdFrom: '', createdTo: '' })
    ).toEqual([]);
  });
});
