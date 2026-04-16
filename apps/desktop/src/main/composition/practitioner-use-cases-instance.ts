import { PractitionerUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const practitionerUseCases = new PractitionerUseCases(persistence, auditPort);
