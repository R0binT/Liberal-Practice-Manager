import fs from 'node:fs';

import nodemailer from 'nodemailer';

import type { EmailConnectionConfig, SendEmailInput } from '../../../../shared/types/email';
import { emailService } from '../email';
import { getOAuth2ClientCredentials } from '../oauth2';

const sendMail = jest.fn();
const verify = jest.fn();

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => ({
      sendMail: (...args: readonly unknown[]) => sendMail(...args),
      verify: (...args: readonly unknown[]) => verify(...args),
    })),
  },
}));

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
}));

jest.mock('../oauth2', () => ({
  getOAuth2ClientCredentials: jest.fn(() => ({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    tokenUrl: 'https://token.example/token',
  })),
}));

jest.mock('../../../utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const existsSync = jest.mocked(fs.existsSync);
const createTransport = jest.mocked(nodemailer.createTransport);

const oauthConfig = (
  provider: EmailConnectionConfig['provider'],
  email = 'ada@example.com'
): EmailConnectionConfig => ({
  provider,
  authType: 'oauth2',
  email,
  secret: 'refresh-token',
});

const appPasswordConfig = (provider: EmailConnectionConfig['provider']): EmailConnectionConfig => ({
  provider,
  authType: 'appPassword',
  email: 'ada@example.com',
  secret: 'app-secret',
});

const message = (overrides: Partial<SendEmailInput> = {}): SendEmailInput => ({
  to: 'patient@example.com',
  subject: 'Facture',
  body: 'Bonjour',
  ...overrides,
});

const sentOptions = (): nodemailer.SendMailOptions => {
  const calls = sendMail.mock.calls;
  const options = calls[calls.length - 1]?.[0] as nodemailer.SendMailOptions | undefined;
  if (!options) {
    throw new Error('email was not sent');
  }
  return options;
};

describe('emailService', () => {
  beforeEach(() => {
    emailService.disconnect();
    sendMail.mockReset();
    verify.mockReset();
    existsSync.mockReset();
    createTransport.mockReset();
    jest.mocked(getOAuth2ClientCredentials).mockReturnValue({
      clientId: 'client-id',
      clientSecret: 'client-secret',
      tokenUrl: 'https://token.example/token',
    });
    createTransport.mockImplementation(
      () =>
        ({
          sendMail: (...args: readonly unknown[]) => sendMail(...args),
          verify: (...args: readonly unknown[]) => verify(...args),
        }) as unknown as ReturnType<typeof nodemailer.createTransport>
    );
    sendMail.mockResolvedValue(undefined);
    verify.mockResolvedValue(undefined);
  });

  it('configures OAuth and app-password transports', () => {
    emailService.configure(oauthConfig('gmail'));
    emailService.configure(oauthConfig('microsoft'));
    emailService.configure(appPasswordConfig('icloud'));
    emailService.configure(appPasswordConfig('yahoo'));
    emailService.configure(appPasswordConfig('aol'));
    const configs = createTransport.mock.calls.map(call => call[0]);
    expect(configs[0]).toMatchObject({ service: 'gmail' });
    expect(configs[1]).toMatchObject({ host: 'smtp-mail.outlook.com', port: 587 });
    expect(configs[2]).toMatchObject({ host: 'smtp.mail.me.com', port: 587, secure: false });
    expect(configs[3]).toMatchObject({ host: 'smtp.mail.yahoo.com', port: 465, secure: true });
    expect(configs[4]).toMatchObject({ host: 'smtp.mail.yahoo.com', secure: true });
    expect(() => emailService.configure(appPasswordConfig('gmail'))).toThrow(
      'App password auth is not supported'
    );
  });

  it('reports whether a mailbox is connected', () => {
    expect(emailService.isConfigured()).toBe(false);
    expect(emailService.getEmail()).toBeNull();
    emailService.configure(oauthConfig('gmail', 'ada@example.com'));
    expect(emailService.isConfigured()).toBe(true);
    expect(emailService.getEmail()).toBe('ada@example.com');
    emailService.disconnect();
    expect(emailService.isConfigured()).toBe(false);
    expect(emailService.getEmail()).toBeNull();
  });

  it('verifies the SMTP connection and maps token errors', async () => {
    await expect(emailService.testConnection()).resolves.toEqual({
      success: false,
      error: 'Email service not configured',
    });
    emailService.configure(oauthConfig('gmail'));
    await expect(emailService.testConnection()).resolves.toEqual({ success: true });
    verify.mockRejectedValueOnce(new Error('invalid_grant'));
    await expect(emailService.testConnection()).resolves.toEqual({
      success: false,
      error: 'Token expired or revoked. Please reconnect your account.',
    });
    verify.mockRejectedValueOnce(new Error('Token has been expired or revoked'));
    await expect(emailService.testConnection()).resolves.toMatchObject({ success: false });
    verify.mockRejectedValueOnce(new Error('socket hang up'));
    await expect(emailService.testConnection()).resolves.toEqual({
      success: false,
      error: 'socket hang up',
    });
    verify.mockRejectedValueOnce('down');
    await expect(emailService.testConnection()).resolves.toEqual({
      success: false,
      error: 'Unknown error',
    });
  });

  it('sends a message with strict headers, html, and an attachment', async () => {
    await expect(emailService.sendEmail(message())).resolves.toEqual({
      success: false,
      error: 'Email service not configured',
    });
    emailService.configure(oauthConfig('gmail', 'ada@example.com'));
    existsSync.mockReturnValue(true);
    await emailService.sendEmail(
      message({
        to: 'not-an-email, ada@neuf.fr, user@mail.sfr.fr',
        fromName: 'Ada "A" Lovelace',
        replyTo: '  reply@example.com  ',
        html: '<p>Hi</p>',
        attachmentPath: 'C:/docs/facture.pdf',
        attachmentName: 'facture.pdf',
        strictCompatibilityMode: true,
      })
    );
    const strict = sentOptions();
    expect(strict.from).toBe('"Ada \\"A\\" Lovelace" <ada@example.com>');
    expect(strict.replyTo).toBe('reply@example.com');
    expect(strict.html).toBeUndefined();
    expect(strict.xMailer).toBe(false);
    expect(String(strict.messageId)).toContain('@example.com');
    expect(strict.attachments?.[0]).toMatchObject({
      filename: 'facture.pdf',
      contentType: 'application/pdf',
    });

    emailService.configure(oauthConfig('gmail', 'nodomain'));
    await emailService.sendEmail(
      message({
        to: 'person@example.com',
        html: '<p>Hi</p>',
        attachmentPath: 'C:/docs/facture.pdf',
        replyTo: '   ',
      })
    );
    const plain = sentOptions();
    expect(plain.from).toBe('nodomain');
    expect(plain.html).toBe('<p>Hi</p>');
    expect(plain.replyTo).toBe('nodomain');
    expect(plain.attachments?.[0]?.filename).toBe('facture.pdf');
    expect(String(plain.messageId)).toContain('@localhost');

    emailService.configure(oauthConfig('gmail', 'ada@'));
    existsSync.mockReturnValue(false);
    await emailService.sendEmail(message({ attachmentPath: 'C:/missing.pdf' }));
    const bare = sentOptions();
    expect(bare.attachments).toBeUndefined();
    expect(String(bare.messageId)).toContain('@localhost');
  });

  it('ignores a recipient that has no domain', async () => {
    emailService.configure(oauthConfig('gmail'));
    await emailService.sendEmail(message({ to: 'clinic' }));
    expect(sentOptions().to).toBe('clinic');
  });

  it('returns the transport error when sending fails', async () => {
    emailService.configure(oauthConfig('gmail'));
    sendMail.mockRejectedValueOnce(new Error('mailbox full'));
    await expect(emailService.sendEmail(message())).resolves.toEqual({
      success: false,
      error: 'mailbox full',
    });
    sendMail.mockRejectedValueOnce('nope');
    await expect(emailService.sendEmail(message())).resolves.toEqual({
      success: false,
      error: 'Unknown error',
    });
  });
});
