import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import type { AppDataSnapshot } from '../types/app-data-snapshot';

export class DataBackupUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public exportFullSnapshot(): AppDataSnapshot {
    return this.persistence.exportData();
  }

  public importFullSnapshot(snapshot: AppDataSnapshot): void {
    this.persistence.importData(snapshot);
  }

  public logFullDataExport(): void {
    this.audit.log('export', 'system', undefined, 'Full data export');
  }

  public logFullDataImport(): void {
    this.audit.log('import', 'system', undefined, 'Full data import');
  }
}
