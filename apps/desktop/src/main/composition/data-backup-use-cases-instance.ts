import { DataBackupUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const dataBackupUseCases = new DataBackupUseCases(persistence, auditPort);
