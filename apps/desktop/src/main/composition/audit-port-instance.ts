import type { AuditPort } from '@practice-manager/application';
import type { AuditAction, AuditEntityType } from '@practice-manager/shared';

import { auditService } from '../adapters/audit/audit';

export const auditPort: AuditPort = {
  log: (
    action: AuditAction,
    entityType: AuditEntityType,
    entityId?: number,
    details?: string
  ): void => {
    auditService.log(action, entityType, entityId, details);
  },
};
