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
});
