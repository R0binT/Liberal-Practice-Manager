import type { AuditReadPort } from '@practice-manager/application';

import { auditService } from '../adapters/audit/audit';

export const auditReadPort: AuditReadPort = {
  getLog: filters => auditService.getLog(filters),
  getLogCount: filters => auditService.getLogCount(filters),
};
