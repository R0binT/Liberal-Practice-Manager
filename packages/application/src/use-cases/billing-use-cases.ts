import type {
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  CreateBillingSessionInput,
  MonthlyRevenueListPageResult,
  MonthlyRevenueListQuery,
  Patient,
  UpdateBillingSessionInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import type { CalendarSyncPort } from '../ports/calendar-sync-port';

export class BillingUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort,
    private readonly calendar: CalendarSyncPort
  ) {}

  public async createBillingSession(
    session: CreateBillingSessionInput
  ): Promise<BillingSession> {
    const created = this.persistence.createBillingSession(session);
    this.audit.log('create', 'billing_session', created.id);
    if (created.id) {
      await this.calendar.syncAfterAppointmentMutation(created.id, 'upsert');
    }
    return created;
  }

  public getBillingSessionById(
    id: number
  ): (BillingSession & { patient: Patient }) | undefined {
    this.audit.log('read', 'billing_session', id, 'Retrieved billing session');
    return this.persistence.getBillingSessionById(id);
  }

  public getBillingSessionsByPatient(patientId: number): BillingSession[] {
    this.audit.log(
      'read',
      'billing_session',
      patientId,
      'Retrieved billing sessions for patient'
    );
    return this.persistence.getBillingSessionsByPatient(patientId);
  }

  public listBillingSessionsPage(
    query: BillingSessionListQuery
  ): BillingSessionListPageResult {
    this.audit.log('read', 'billing_session', undefined, 'Retrieved billing session page');
    return this.persistence.listBillingSessionsPage(query);
  }

  public listMonthlyRevenuePage(
    query: MonthlyRevenueListQuery
  ): MonthlyRevenueListPageResult {
    this.audit.log('read', 'billing_session', undefined, 'Retrieved monthly revenue page');
    return this.persistence.listMonthlyRevenuePage(query);
  }

  public async updateBillingSession(
    id: number,
    session: UpdateBillingSessionInput
  ): Promise<BillingSession> {
    const updated = this.persistence.updateBillingSession(id, session);
    this.audit.log('update', 'billing_session', id);
    await this.calendar.syncAfterAppointmentMutation(id, 'upsert');
    return updated;
  }

  public async deleteBillingSession(id: number): Promise<boolean> {
    const result = this.persistence.deleteBillingSession(id);
    this.audit.log('delete', 'billing_session', id);
    if (result) {
      await this.calendar.syncAfterAppointmentMutation(id, 'delete');
    }
    return result;
  }
}
