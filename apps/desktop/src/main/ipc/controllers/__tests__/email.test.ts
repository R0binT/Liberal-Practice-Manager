jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/email/email', () => ({
  emailService: {
    configure: jest.fn(),
    disconnect: jest.fn(),
    isConfigured: jest.fn(),
    testConnection: jest.fn(),
    sendEmail: jest.fn(),
  },
}));

jest.mock('../../../adapters/email/gmail-api', () => ({
  fetchGmailSignature: jest.fn(),
}));

jest.mock('../../../adapters/email/oauth2', () => ({
  startOAuth2Flow: jest.fn(),
  revokeToken: jest.fn(),
  isOAuth2Configured: jest.fn(),
}));

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
  ensureEntitled: jest.fn(),
}));

jest.mock('../../../composition/email-patient-contact-use-cases-instance', () => ({
  emailPatientContactUseCases: {
    persistRecipientEmailIfPatientHasNoEmail: jest.fn(),
  },
}));

jest.mock('../../../composition/email-preferences-use-cases-instance', () => ({
  emailPreferencesUseCases: {
    getSignatureSettings: jest.fn(),
    setUseGmailSignature: jest.fn(),
    setCustomSignaturePlaintext: jest.fn(),
    getEmailTemplates: jest.fn(),
    saveEmailTemplates: jest.fn(),
  },
}));

jest.mock('../../../persistence', () => ({
  persistence: {
    ensureInitialized: jest.fn(),
    getEmailOAuth2Config: jest.fn(),
    saveEmailOAuth2Config: jest.fn(),
    clearEmailOAuth2Config: jest.fn(),
    getPractitioner: jest.fn(),
    getPatientById: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { emailService } from '../../../adapters/email/email';
import { fetchGmailSignature } from '../../../adapters/email/gmail-api';
import { isOAuth2Configured, revokeToken, startOAuth2Flow } from '../../../adapters/email/oauth2';
import { ensureUnlocked } from '../../../adapters/security';
import { emailPatientContactUseCases } from '../../../composition/email-patient-contact-use-cases-instance';
import { emailPreferencesUseCases } from '../../../composition/email-preferences-use-cases-instance';
import { IPC_CHANNELS } from '../../../config/constants';
import { persistence } from '../../../persistence';
import { registerEmailHandlers } from '../email';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerEmailHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const ensureInitialized = mockedFn(persistence.ensureInitialized);
const getEmailConfig = mockedFn(persistence.getEmailOAuth2Config);
const isConfigured = mockedFn(emailService.isConfigured);
const testConnection = mockedFn(emailService.testConnection);
const sendEmail = mockedFn(emailService.sendEmail);
const startOAuth = mockedFn(startOAuth2Flow);
const revoke = mockedFn(revokeToken);
const oauthConfigured = mockedFn(isOAuth2Configured);
const fetchSignature = mockedFn(fetchGmailSignature);
const getSignatureSettings = mockedFn(emailPreferencesUseCases.getSignatureSettings);
const setUseGmailSignature = mockedFn(emailPreferencesUseCases.setUseGmailSignature);
const setCustomSignature = mockedFn(emailPreferencesUseCases.setCustomSignaturePlaintext);
const getTemplates = mockedFn(emailPreferencesUseCases.getEmailTemplates);
const saveTemplates = mockedFn(emailPreferencesUseCases.saveEmailTemplates);
const persistEmail = mockedFn(emailPatientContactUseCases.persistRecipientEmailIfPatientHasNoEmail);
const getPractitioner = mockedFn(persistence.getPractitioner);
const getPatientById = mockedFn(persistence.getPatientById);

const gmailConfig = {
  provider: 'gmail',
  authType: 'oauth2',
  email: 'ada@gmail.com',
  secret: 'refresh',
};

describe('email IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    ensureInitialized.mockResolvedValue(undefined);
    getSignatureSettings.mockReturnValue({
      useGmailSignature: false,
      customSignaturePlain: '',
    });
    getEmailConfig.mockReturnValue(null);
    oauthConfigured.mockReturnValue(true);
    isConfigured.mockReturnValue(true);
    testConnection.mockResolvedValue({ success: true });
    sendEmail.mockResolvedValue({ success: true });
    fetchSignature.mockResolvedValue('');
    getPractitioner.mockReturnValue(null);
    getPatientById.mockReturnValue(null);
    persistEmail.mockReturnValue(false);
    startOAuth.mockResolvedValue({
      success: true,
      email: 'ada@gmail.com',
      tokens: { refreshToken: 'refresh' },
    });
  });

  it('returns a disconnected config and a connected config', async () => {
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_CONFIG)).resolves.toMatchObject({
      connected: false,
    });
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: '', authType: '' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_CONFIG)).resolves.toMatchObject({
      connected: true,
      provider: 'gmail',
    });
    getEmailConfig.mockReturnValue(gmailConfig);
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_CONFIG)).resolves.toMatchObject({
      email: 'ada@gmail.com',
    });
  });

  it('rethrows when reading the email config fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_CONFIG)).rejects.toThrow('locked');
  });

  it('saves signature preferences and templates', async () => {
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_SET_USE_GMAIL_SIGNATURE, true)).resolves.toEqual({
      success: true,
    });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE, 'Thanks')).resolves.toEqual(
      {
        success: true,
      }
    );
    await invokeHandler(IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE, undefined);
    expect(setCustomSignature).toHaveBeenCalledWith('');
    expect(setUseGmailSignature).toHaveBeenCalledWith(true);
    getTemplates.mockReturnValue({ invoice: 'Hello' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_TEMPLATES)).resolves.toEqual({
      invoice: 'Hello',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_SAVE_TEMPLATES, { invoice: 'Hi' })
    ).resolves.toEqual({ success: true });
  });

  it('rethrows preference and template failures', async () => {
    setUseGmailSignature.mockImplementation(() => {
      throw new Error('flag');
    });
    setCustomSignature.mockImplementation(() => {
      throw new Error('sig');
    });
    getTemplates.mockImplementation(() => {
      throw new Error('templates');
    });
    saveTemplates.mockImplementation(() => {
      throw new Error('save');
    });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_SET_USE_GMAIL_SIGNATURE, false)).rejects.toThrow(
      'flag'
    );
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE, 'x')).rejects.toThrow(
      'sig'
    );
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_GET_TEMPLATES)).rejects.toThrow('templates');
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_SAVE_TEMPLATES, {})).rejects.toThrow('save');
  });

  it('connects Gmail and Microsoft OAuth accounts', async () => {
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: true,
        email: 'ada@gmail.com',
      }
    );
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'microsoft' })
    ).resolves.toEqual({ success: true, email: 'ada@gmail.com' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, undefined)).resolves.toEqual({
      success: true,
      email: 'ada@gmail.com',
    });
  });

  it('returns OAuth connection failures', async () => {
    startOAuth.mockResolvedValue({ success: false, error: 'denied' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: false,
        error: 'denied',
      }
    );
    startOAuth.mockResolvedValue({ success: false, error: '' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: false,
        error: 'Connection failed',
      }
    );
    startOAuth.mockResolvedValue({ success: true, email: '', tokens: { refreshToken: 't' } });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: false,
        error: 'Connection failed',
      }
    );
    startOAuth.mockResolvedValue({ success: true, email: 'ada@gmail.com' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: false,
        error: 'Connection failed',
      }
    );
  });

  it('connects app-password providers and rejects incomplete credentials', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, {
        provider: 'icloud',
        email: ' ada@icloud.com ',
        appPassword: ' app ',
      })
    ).resolves.toEqual({ success: true, email: 'ada@icloud.com' });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, {
        provider: 'yahoo',
        email: 'ada@yahoo.com',
        appPassword: 'app',
      })
    ).resolves.toEqual({ success: true, email: 'ada@yahoo.com' });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, {
        provider: 'aol',
        email: 'ada@aol.com',
        appPassword: 'app',
      })
    ).resolves.toEqual({ success: true, email: 'ada@aol.com' });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'icloud' })
    ).resolves.toEqual({
      success: false,
      error: 'icloud requires an email and app-specific password.',
    });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, {
        provider: 'icloud',
        email: 'ada@icloud.com',
        appPassword: '   ',
      })
    ).resolves.toMatchObject({ success: false });
  });

  it('rejects an unsupported provider and connection exceptions', async () => {
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'fastmail' })
    ).resolves.toEqual({ success: false, error: 'Unsupported provider: fastmail' });
    startOAuth.mockRejectedValue(new Error('network'));
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_CONNECT, { provider: 'gmail' })).resolves.toEqual(
      {
        success: false,
        error: 'network',
      }
    );
  });

  it('disconnects Gmail, Microsoft, and other stored accounts', async () => {
    getEmailConfig.mockReturnValue(gmailConfig);
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT)).resolves.toEqual({ success: true });
    expect(revoke).toHaveBeenCalledWith('gmail', 'refresh');
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: 'microsoft' });
    await invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT);
    expect(revoke).toHaveBeenCalledWith('microsoft', 'refresh');
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: 'icloud' });
    await invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT);
    getEmailConfig.mockReturnValue({ ...gmailConfig, secret: '' });
    await invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT);
    getEmailConfig.mockReturnValue(null);
    await invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT);
  });

  it('returns an error response when disconnect fails', async () => {
    getEmailConfig.mockImplementation(() => {
      throw new Error('db');
    });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_DISCONNECT)).resolves.toEqual({
      success: false,
      error: 'db',
    });
  });

  it('tests a configured account and configures one from the database', async () => {
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_TEST)).resolves.toEqual({ success: true });
    isConfigured.mockReturnValue(false);
    getEmailConfig.mockReturnValue(gmailConfig);
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_TEST)).resolves.toEqual({ success: true });
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: '', authType: '' });
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_TEST)).resolves.toEqual({ success: true });
    expect(emailService.configure).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'gmail', authType: 'oauth2' })
    );
    getEmailConfig.mockReturnValue(null);
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_TEST)).resolves.toEqual({
      success: false,
      error: 'Email not configured',
    });
  });

  it('returns an error response when the email test throws', async () => {
    testConnection.mockRejectedValue(new Error('smtp'));
    await expect(invokeHandler(IPC_CHANNELS.EMAIL_TEST)).resolves.toEqual({
      success: false,
      error: 'smtp',
    });
  });

  it('sends with a Gmail signature, a custom signature, and a plain body', async () => {
    getEmailConfig.mockReturnValue(gmailConfig);
    getSignatureSettings.mockReturnValue({
      useGmailSignature: true,
      customSignaturePlain: '',
    });
    fetchSignature.mockResolvedValue(
      'Hi<br>there<br/>x<br />y<div>z</div>&nbsp;&amp;&lt;&gt;&quot;'
    );
    getPractitioner.mockReturnValue({ name: ' Dr Ada ' });
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
        to: 'pat@example.com',
        subject: 'Invoice',
        body: 'Hello & <world> "q"',
        patientId: 4,
        documentType: 'invoice',
        documentIdentifier: 'F 1',
        patientDisplayName: 'Ada Lovelace',
        attachmentName: 'file.pdf',
        fromName: ' Doc ',
        replyTo: 'doc@example.com',
      })
    ).resolves.toEqual({ success: true });
    fetchSignature.mockResolvedValue('');
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Invoice',
      body: 'Hello',
    });
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: 'microsoft' });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Invoice',
      body: 'Hello',
    });
    getEmailConfig.mockReturnValue({ ...gmailConfig, authType: 'appPassword' });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Invoice',
      body: 'Hello',
    });
    getEmailConfig.mockReturnValue(gmailConfig);
    getSignatureSettings.mockReturnValue({
      useGmailSignature: false,
      customSignaturePlain: 'Best\nwishes',
    });
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: 'microsoft', authType: 'oauth2' });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Quote',
      body: 'Quote <body>',
      documentType: 'quote',
      documentIdentifier: 'Q/1',
      attachmentName: 'a<b>c:d"e/f\\g|h?i*  name.pdf',
      patientDisplayName: 'Pat',
    });
    getSignatureSettings.mockReturnValue({ useGmailSignature: false, customSignaturePlain: '   ' });
    getEmailConfig.mockReturnValue({ ...gmailConfig, provider: 'icloud', authType: 'appPassword' });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Plain',
      body: 'Plain',
    });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'Html',
      body: 'Plain',
      html: '<p>already</p>',
    });
  });

  it('covers sender, attachment, and patient name fallbacks', async () => {
    isConfigured.mockReturnValue(false);
    getEmailConfig.mockReturnValue(gmailConfig);
    getPractitioner.mockReturnValue({ name: 'Dr' });
    getPatientById.mockReturnValue({ firstName: 'Ada', lastName: 'Lovelace' });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
      patientId: 4,
      fromName: '   ',
      replyTo: '   ',
      patientDisplayName: '   ',
      documentType: 'invoice',
      attachmentName: 'keep.pdf',
    });
    getPractitioner.mockReturnValue({ name: '   ' });
    getPatientById.mockReturnValue(null);
    getEmailConfig.mockReturnValue(null);
    isConfigured.mockReturnValue(true);
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
      documentType: 'invoice',
      documentIdentifier: '<>:"/\\|?*',
      attachmentName: 'keep.pdf',
    });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      subject: 'S',
      body: 'B',
      attachmentName: '   ',
      documentIdentifier: 'Q-1',
    });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      subject: 'S',
      body: 'B',
      documentType: 'quote',
      documentIdentifier: 'Q-9',
      attachmentName: 'devis.pdf',
    });
  });

  it('saves the recipient when the send succeeds and ignores save failures', async () => {
    persistEmail.mockReturnValueOnce(true);
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: ' pat@example.com ',
      subject: 'S',
      body: 'B',
      patientId: 4,
    });
    persistEmail.mockReturnValueOnce(false);
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
      patientId: 4,
    });
    persistEmail.mockImplementation(() => {
      throw new Error('save email');
    });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
      patientId: 4,
    });
    sendEmail.mockResolvedValue({ success: false });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
      patientId: 4,
    });
    sendEmail.mockResolvedValue({ success: true });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: '   ',
      subject: 'S',
      body: 'B',
      patientId: 4,
    });
    await invokeHandler(IPC_CHANNELS.EMAIL_SEND, {
      to: 'pat@example.com',
      subject: 'S',
      body: 'B',
    });
  });

  it('returns not configured and send exceptions', async () => {
    isConfigured.mockReturnValue(false);
    getEmailConfig.mockReturnValue(null);
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_SEND, { to: 'a@b.c', subject: 'S', body: 'B' })
    ).resolves.toEqual({ success: false, error: 'Email not configured' });
    isConfigured.mockReturnValue(true);
    sendEmail.mockRejectedValue(new Error('smtp'));
    await expect(
      invokeHandler(IPC_CHANNELS.EMAIL_SEND, { to: 'a@b.c', subject: 'S', body: 'B' })
    ).resolves.toEqual({ success: false, error: 'smtp' });
  });
});
