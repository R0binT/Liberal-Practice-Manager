export {
  PaymentMethod,
  PaymentStatus,
  type BillingSession,
  type BillingSessionWithPatient,
  type CreateBillingSessionInput,
  type UpdateBillingSessionInput,
} from '@practice-manager/shared';

export type BillingSessionListQuery = {
  readonly patientNameQuery: string;
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly page: number;
  readonly pageSize: number;
};

export type BillingSessionListPageResult = {
  readonly sessions: (import('@practice-manager/shared').BillingSession & {
    patient: import('@practice-manager/shared').Patient;
  })[];
  readonly totalCount: number;
};
