import { InvoiceUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

export const invoiceUseCases = new InvoiceUseCases(persistence, auditPort);
