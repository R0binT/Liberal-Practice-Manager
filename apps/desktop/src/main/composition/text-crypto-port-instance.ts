import type { TextCryptoPort } from '@practice-manager/application';

import { decryptText, encryptText } from '../adapters/security';

export const textCryptoPort: TextCryptoPort = {
  encrypt: (plainText: string): string => encryptText(plainText),
  decrypt: (cipherText: string): string => decryptText(cipherText),
};
