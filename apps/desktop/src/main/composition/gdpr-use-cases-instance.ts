import { GdprUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';
import { auditReadPort } from './audit-read-port-instance';
import { fileDeletionPort } from './file-deletion-port-instance';

export const gdprUseCases = new GdprUseCases(
  persistence,
  auditPort,
  auditReadPort,
  fileDeletionPort
);
