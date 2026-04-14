export type { CreatePatientInput, Patient, UpdatePatientInput } from '@practice-manager/shared';

export type PatientListSortBy =
  | 'lastname-desc'
  | 'lastname-asc'
  | 'firstname-desc'
  | 'firstname-asc'
  | 'date-desc'
  | 'date-asc';

export type PatientListQuery = {
  readonly searchQuery: string;
  readonly sortBy: PatientListSortBy;
  readonly page: number;
  readonly pageSize: number;
};

export type PatientListPageResult = {
  readonly patients: import('@practice-manager/shared').Patient[];
  readonly totalCount: number;
};
