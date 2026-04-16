import { QuoteUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const quoteUseCases = new QuoteUseCases(persistence, auditPort);
