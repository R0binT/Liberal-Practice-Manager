import { PatientUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const patientUseCases = new PatientUseCases(persistence, auditPort);
