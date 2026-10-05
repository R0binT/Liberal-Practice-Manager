import {
  isSessionCountedInRevenue,
  type BillingSession,
  type Invoice,
  type Patient,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';

export type MonthlyRevenueSummaryRow =
  | { readonly kind: 'month_header'; readonly monthLabel: string }
  | {
      readonly kind: 'patient';
      readonly patientName: string;
      readonly appointments: number;
      readonly amount: string;
    }
  | {
      readonly kind: 'subtotal';
      readonly monthLabel: string;
      readonly appointments: number;
      readonly amount: string;
    }
  | { readonly kind: 'spacer' }
  | {
      readonly kind: 'grand_total';
      readonly appointments: number;
      readonly amount: string;
    };

export type MonthlyRevenueInvoiceDetailRow = {
  readonly date: string;
  readonly identifier: string;
  readonly patient: string | undefined;
  readonly amount: string;
  readonly status: string;
  readonly paymentMethod: string;
};

export type MonthlyRevenueExportBuildResult =
  | { readonly ok: false; readonly error: string }
  | {
      readonly ok: true;
      readonly summaryRows: readonly MonthlyRevenueSummaryRow[];
      readonly detailRows: readonly MonthlyRevenueInvoiceDetailRow[];
    };

const invoiceMonthKey = (invoice: Invoice): string => {
  const date = invoice.periodEnd
    ? new Date(invoice.periodEnd)
    : invoice.periodStart
      ? new Date(invoice.periodStart)
      : new Date(invoice.createdAt);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const EXPORT_PAGE_SIZE = 100;

const lastDayOfMonthKey = (monthKey: string): string => {
  const [ys, mss] = monthKey.split('-');
  const y = Number(ys);
  const m = Number(mss);
  const last = new Date(y, m, 0).getDate();
  return `${monthKey}-${String(last).padStart(2, '0')}`;
};

const formatPaymentMethod = (invoice: Invoice): string => {
  if (!invoice.paymentMethod) {
    return '-';
  }
  if (invoice.paymentMethod === 'cash') {
    return 'Cash';
  }
  if (invoice.paymentMethod === 'credit_card') {
    return 'Credit card';
  }
  if (invoice.paymentMethod === 'check') {
    return 'Check';
  }
  if (invoice.paymentMethod === 'bank_transfer') {
    return 'Bank transfer';
  }
  return 'Other';
};

/**
 * Builds a portable plan for monthly revenue Excel export (driving adapter writes .xlsx).
 */
export class MonthlyRevenueExportUseCases {
  public constructor(private readonly persistence: PersistencePort) {}

  public buildExportPlan(
    monthKeys: readonly string[],
    patientQuery: string
  ): MonthlyRevenueExportBuildResult {
    const selectedMonthKeysSet = new Set(monthKeys);
    if (monthKeys.length === 0) {
      return { ok: false, error: 'No months selected' };
    }
    const normalizedPatientQuery = patientQuery.trim().toLowerCase();
    const sortedInputMonthKeys = [...selectedMonthKeysSet].sort();
    const rangeFrom = `${sortedInputMonthKeys[0]}-01`;
    const rangeTo = lastDayOfMonthKey(
      sortedInputMonthKeys[sortedInputMonthKeys.length - 1] as string
    );
    const monthlyData: {
      [monthKey: string]: {
        appointments: (BillingSession & { patient: Patient })[];
        total: number;
        totalAppointments: number;
      };
    } = {};
    const patientMonthlyData: {
      [monthKey: string]: { [patientName: string]: { amount: number; appointments: number } };
    } = {};
    let appointmentPage = 0;
    let appointmentTotalCount = 0;
    for (;;) {
      const pageResult = this.persistence.listBillingSessionsPage({
        patientNameQuery: '',
        dateFrom: rangeFrom,
        dateTo: rangeTo,
        page: appointmentPage,
        pageSize: EXPORT_PAGE_SIZE,
      });
      appointmentTotalCount = pageResult.totalCount;
      for (const appointment of pageResult.sessions) {
        if (!isSessionCountedInRevenue(appointment)) {
          continue;
        }
        const date = new Date(appointment.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (!selectedMonthKeysSet.has(monthKey)) {
          continue;
        }
        const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
        if (normalizedPatientQuery && !patientName.toLowerCase().includes(normalizedPatientQuery)) {
          continue;
        }
        if (!monthlyData[monthKey]) {
          monthlyData[monthKey] = { appointments: [], total: 0, totalAppointments: 0 };
        }
        monthlyData[monthKey].appointments.push(appointment);
        monthlyData[monthKey].total += appointment.price;
        monthlyData[monthKey].totalAppointments += 1;
        if (!patientMonthlyData[monthKey]) {
          patientMonthlyData[monthKey] = {};
        }
        if (!patientMonthlyData[monthKey][patientName]) {
          patientMonthlyData[monthKey][patientName] = { amount: 0, appointments: 0 };
        }
        patientMonthlyData[monthKey][patientName].amount += appointment.price;
        patientMonthlyData[monthKey][patientName].appointments += 1;
      }
      if (
        pageResult.sessions.length === 0 ||
        (appointmentPage + 1) * EXPORT_PAGE_SIZE >= appointmentTotalCount
      ) {
        break;
      }
      appointmentPage += 1;
    }
    if (Object.keys(monthlyData).length === 0) {
      return { ok: false, error: 'No appointments found for selected months' };
    }
    const sortedMonths = Object.keys(monthlyData).sort();
    const summaryRows: MonthlyRevenueSummaryRow[] = [];
    for (const monthKey of sortedMonths) {
      const date = new Date(`${monthKey}-01`);
      const monthLabel = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
      const data = monthlyData[monthKey];
      const patientData = patientMonthlyData[monthKey];
      const sortedPatients = Object.keys(patientData).sort();
      summaryRows.push({ kind: 'month_header', monthLabel });
      for (const patientName of sortedPatients) {
        const patientInfo = patientData[patientName];
        summaryRows.push({
          kind: 'patient',
          patientName,
          appointments: patientInfo.appointments,
          amount: patientInfo.amount.toFixed(2),
        });
      }
      summaryRows.push({
        kind: 'subtotal',
        monthLabel,
        appointments: data.totalAppointments,
        amount: data.total.toFixed(2),
      });
      summaryRows.push({ kind: 'spacer' });
    }
    const grandTotal = Object.values(monthlyData).reduce((sum, month) => sum + month.total, 0);
    const grandTotalAppointments = Object.values(monthlyData).reduce(
      (sum, month) => sum + month.totalAppointments,
      0
    );
    summaryRows.push({
      kind: 'grand_total',
      appointments: grandTotalAppointments,
      amount: grandTotal.toFixed(2),
    });
    const invoicesInSelectedMonths: Invoice[] = [];
    let invoicePage = 0;
    let invoiceTotalCount = 0;
    for (;;) {
      const invPage = this.persistence.listInvoicesPage({
        patientNameQuery: '',
        createdFrom: '',
        createdTo: '',
        page: invoicePage,
        pageSize: EXPORT_PAGE_SIZE,
      });
      invoiceTotalCount = invPage.totalCount;
      for (const invoice of invPage.invoices) {
        const monthKey = invoiceMonthKey(invoice);
        if (!selectedMonthKeysSet.has(monthKey)) {
          continue;
        }
        if (!normalizedPatientQuery) {
          invoicesInSelectedMonths.push(invoice);
          continue;
        }
        if ((invoice.patientName ?? '').toLowerCase().includes(normalizedPatientQuery)) {
          invoicesInSelectedMonths.push(invoice);
        }
      }
      if (
        invPage.invoices.length === 0 ||
        (invoicePage + 1) * EXPORT_PAGE_SIZE >= invoiceTotalCount
      ) {
        break;
      }
      invoicePage += 1;
    }
    const sortedInvoices = [...invoicesInSelectedMonths].sort((a, b) => {
      const dateA = a.periodEnd
        ? new Date(a.periodEnd)
        : a.periodStart
          ? new Date(a.periodStart)
          : new Date(a.createdAt);
      const dateB = b.periodEnd
        ? new Date(b.periodEnd)
        : b.periodStart
          ? new Date(b.periodStart)
          : new Date(b.createdAt);
      return dateA.getTime() - dateB.getTime();
    });
    const detailRows: MonthlyRevenueInvoiceDetailRow[] = sortedInvoices.map(invoice => {
      const date = invoice.periodEnd
        ? new Date(invoice.periodEnd)
        : invoice.periodStart
          ? new Date(invoice.periodStart)
          : new Date(invoice.createdAt);
      const status = invoice.paymentStatus === 'paid' ? 'Paid' : 'Pending';
      return {
        date: date.toLocaleDateString('en-US'),
        identifier: invoice.invoiceIdentifier || '-',
        patient: invoice.patientName,
        amount: invoice.totalAmount.toFixed(2),
        status,
        paymentMethod: formatPaymentMethod(invoice),
      };
    });
    return { ok: true, summaryRows, detailRows };
  }
}
