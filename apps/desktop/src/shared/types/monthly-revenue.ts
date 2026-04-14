export type MonthlyRevenueListQuery = {
  readonly patientNameQuery: string;
  readonly monthFilterKey: string;
  readonly page: number;
  readonly pageSize: number;
};

export type MonthlyRevenuePatientSummary = {
  readonly patientId: number;
  readonly patientName: string;
  readonly totalAmount: number;
  readonly totalAppointments: number;
};

export type MonthlyRevenueMonthSummary = {
  readonly monthKey: string;
  readonly total: number;
  readonly totalAppointments: number;
  readonly totalPastAmount?: number;
  readonly patients: MonthlyRevenuePatientSummary[];
};

export type MonthlyRevenueMonthTotals = {
  readonly monthKey: string;
  readonly total: number;
  readonly totalAppointments: number;
  readonly totalPastAmount?: number;
};

export type MonthlyRevenueListPageResult = {
  readonly months: MonthlyRevenueMonthSummary[];
  readonly monthTotals: MonthlyRevenueMonthTotals[];
  readonly totalCount: number;
  readonly patientNames: string[];
};
