import type { EmailTemplates } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { TextCryptoPort } from '../ports/text-crypto-port';

const META_USE_GMAIL_SIGNATURE = 'emailUseGmailSignature';
const META_CUSTOM_SIGNATURE = 'emailCustomSignature';

export class EmailPreferencesUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly textCrypto: TextCryptoPort
  ) {}

  public getEmailTemplates(): EmailTemplates {
    return this.persistence.getEmailTemplates();
  }

  public saveEmailTemplates(templates: EmailTemplates): void {
    this.persistence.saveEmailTemplates(templates);
  }

  public setUseGmailSignature(use: boolean): void {
    this.persistence.setMetaValue(META_USE_GMAIL_SIGNATURE, use ? 'true' : 'false');
  }

  public setCustomSignaturePlaintext(signature: string): void {
    this.persistence.setMetaValue(META_CUSTOM_SIGNATURE, this.textCrypto.encrypt(signature ?? ''));
  }

  public getSignatureSettings(): {
    readonly useGmailSignature: boolean;
    readonly customSignaturePlain: string;
  } {
    const useGmail = this.persistence.getMetaValue(META_USE_GMAIL_SIGNATURE);
    const encrypted = this.persistence.getMetaValue(META_CUSTOM_SIGNATURE);
    return {
      useGmailSignature: useGmail !== 'false',
      customSignaturePlain: encrypted ? this.textCrypto.decrypt(encrypted) : '',
    };
  }
}
