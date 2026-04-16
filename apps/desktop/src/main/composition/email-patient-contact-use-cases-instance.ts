import { EmailPatientContactUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const emailPatientContactUseCases = new EmailPatientContactUseCases(persistence, auditPort);
