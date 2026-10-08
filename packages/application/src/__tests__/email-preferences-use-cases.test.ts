import type { EmailTemplates } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { TextCryptoPort } from '../ports/text-crypto-port';
import { EmailPreferencesUseCases } from '../use-cases/email-preferences-use-cases';

describe('EmailPreferencesUseCases', () => {
  test('setCustomSignaturePlaintext encrypts before meta write', () => {
    const persistence: jest.Mocked<
      Pick<PersistencePort, 'setMetaValue' | 'getMetaValue' | 'getEmailTemplates' | 'saveEmailTemplates'>
    > = {
      setMetaValue: jest.fn(),
      getMetaValue: jest.fn(),
      getEmailTemplates: jest.fn(),
      saveEmailTemplates: jest.fn(),
    };
    const crypto: TextCryptoPort = {
      encrypt: jest.fn().mockReturnValue('ENC'),
      decrypt: jest.fn(),
    };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    useCases.setCustomSignaturePlaintext('hello');
    expect(crypto.encrypt).toHaveBeenCalledWith('hello');
    expect(persistence.setMetaValue).toHaveBeenCalledWith('emailCustomSignature', 'ENC');
  });

  test('getEmailTemplates and saveEmailTemplates delegate to persistence', () => {
    const templates: EmailTemplates = { invoice: { subject: 'Facture', body: 'Bonjour' } };
    const persistence: jest.Mocked<
      Pick<PersistencePort, 'setMetaValue' | 'getMetaValue' | 'getEmailTemplates' | 'saveEmailTemplates'>
    > = {
      setMetaValue: jest.fn(),
      getMetaValue: jest.fn(),
      getEmailTemplates: jest.fn().mockReturnValue(templates),
      saveEmailTemplates: jest.fn(),
    };
    const crypto: TextCryptoPort = { encrypt: jest.fn(), decrypt: jest.fn() };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    expect(useCases.getEmailTemplates()).toBe(templates);
    useCases.saveEmailTemplates(templates);
    expect(persistence.saveEmailTemplates).toHaveBeenCalledWith(templates);
  });

  test('setUseGmailSignature stores true and false', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'setMetaValue'>> = {
      setMetaValue: jest.fn(),
    };
    const crypto: TextCryptoPort = { encrypt: jest.fn(), decrypt: jest.fn() };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    useCases.setUseGmailSignature(true);
    useCases.setUseGmailSignature(false);
    expect(persistence.setMetaValue).toHaveBeenNthCalledWith(1, 'emailUseGmailSignature', 'true');
    expect(persistence.setMetaValue).toHaveBeenNthCalledWith(2, 'emailUseGmailSignature', 'false');
  });

  test('setCustomSignaturePlaintext encrypts an empty string when plaintext is missing', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'setMetaValue'>> = {
      setMetaValue: jest.fn(),
    };
    const crypto: jest.Mocked<TextCryptoPort> = {
      encrypt: jest.fn().mockReturnValue('ENC'),
      decrypt: jest.fn(),
    };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    useCases.setCustomSignaturePlaintext(undefined as unknown as string);
    expect(crypto.encrypt).toHaveBeenCalledWith('');
  });

  test('getSignatureSettings decrypts a stored signature and treats false as off', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'getMetaValue'>> = {
      getMetaValue: jest.fn((key: string) => {
        if (key === 'emailUseGmailSignature') {
          return 'false';
        }
        if (key === 'emailCustomSignature') {
          return 'ENC';
        }
        return undefined;
      }),
    };
    const crypto: TextCryptoPort = {
      encrypt: jest.fn(),
      decrypt: jest.fn().mockReturnValue('signed'),
    };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    expect(useCases.getSignatureSettings()).toEqual({
      useGmailSignature: false,
      customSignaturePlain: 'signed',
    });
    expect(crypto.decrypt).toHaveBeenCalledWith('ENC');
  });

  test('getSignatureSettings defaults gmail on and signature empty when meta is missing', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'getMetaValue'>> = {
      getMetaValue: jest.fn().mockReturnValue(undefined),
    };
    const crypto: jest.Mocked<TextCryptoPort> = {
      encrypt: jest.fn(),
      decrypt: jest.fn(),
    };
    const useCases = new EmailPreferencesUseCases(
      persistence as unknown as PersistencePort,
      crypto
    );
    expect(useCases.getSignatureSettings()).toEqual({
      useGmailSignature: true,
      customSignaturePlain: '',
    });
    expect(crypto.decrypt).not.toHaveBeenCalled();
  });
});
