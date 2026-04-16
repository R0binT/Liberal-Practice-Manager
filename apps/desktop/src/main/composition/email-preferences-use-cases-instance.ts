import { EmailPreferencesUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

import { textCryptoPort } from './text-crypto-port-instance';

export const emailPreferencesUseCases = new EmailPreferencesUseCases(persistence, textCryptoPort);
