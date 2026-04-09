/**
 * IPC handlers for email operations (multi-provider).
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

import type {
  ConnectEmailInput,
  EmailConnectionConfig,
  EmailProvider,
  EmailTemplates,
  SendEmailInput,
} from '../../../shared/types/email';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { emailService } from '../../services/email/email';
import { fetchGmailSignature } from '../../services/email/gmail-api';
import { startOAuth2Flow, revokeToken, isOAuth2Configured } from '../../services/email/oauth2';
import { decryptText, encryptText, ensureUnlocked } from '../../services/security';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerEmailHandlers(): void {
  function mapDbConfigToConnectionConfig(
    config: ReturnType<typeof dbManager.getEmailOAuth2Config>
  ): EmailConnectionConfig | null {
    if (!config) {
      return null;
    }
    const provider = (config.provider || 'gmail') as EmailProvider;
    const authType = config.authType || 'oauth2';
    return {
      provider,
      authType,
      email: config.email,
      secret: config.secret,
    };
  }

  function isOAuthProvider(provider: EmailProvider): provider is 'gmail' | 'microsoft' {
    return provider === 'gmail' || provider === 'microsoft';
  }

  /**
   * Get email configuration status (connected account email, never the tokens)
   */
  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_GET_CONFIG, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting email config');
      const config = dbManager.getEmailOAuth2Config();
      const useGmailSignature = dbManager.getMetaValue('emailUseGmailSignature');
      const useGmailSignatureSetting = useGmailSignature !== 'false';
      const encryptedCustomSignature = dbManager.getMetaValue('emailCustomSignature');
      const customSignature = encryptedCustomSignature ? decryptText(encryptedCustomSignature) : '';
      if (!config) {
        return {
          connected: false,
          oauthConfigured: true,
          useGmailSignature: useGmailSignatureSetting,
          customSignature,
        };
      }
      const provider = (config.provider || 'gmail') as EmailProvider;
      return {
        connected: true,
        email: config.email,
        provider,
        oauthConfigured: isOAuth2Configured(provider),
        useGmailSignature: useGmailSignatureSetting,
        customSignature,
      };
    } catch (error) {
      logger.error('Failed to get email config', error);
      throw error;
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SET_USE_GMAIL_SIGNATURE,
    async (_event, use: boolean) => {
      try {
        ensureUnlocked();
        dbManager.setMetaValue('emailUseGmailSignature', use ? 'true' : 'false');
        return { success: true };
      } catch (error) {
        logger.error('Failed to set use Gmail signature', error);
        throw error;
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE,
    async (_event, signature: string) => {
      try {
        ensureUnlocked();
        dbManager.setMetaValue('emailCustomSignature', encryptText(signature ?? ''));
        return { success: true };
      } catch (error) {
        logger.error('Failed to set custom signature', error);
        throw error;
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_GET_TEMPLATES, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting email templates');
      return dbManager.getEmailTemplates();
    } catch (error) {
      logger.error('Failed to get email templates', error);
      throw error;
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SAVE_TEMPLATES,
    async (_event, templates: EmailTemplates) => {
      try {
        ensureUnlocked();
        dbManager.saveEmailTemplates(templates);
        return { success: true };
      } catch (error) {
        logger.error('Failed to save email templates', error);
        throw error;
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_CONNECT,
    async (_event, input: ConnectEmailInput) => {
      try {
        ensureUnlocked();
        const provider = input?.provider || 'gmail';
        logger.info('Starting email connection flow', { provider });

        if (isOAuthProvider(provider)) {
          const result = await startOAuth2Flow(provider);
          if (result.success && result.email && result.tokens) {
            dbManager.saveEmailOAuth2Config(
              provider,
              'oauth2',
              result.email,
              result.tokens.refreshToken
            );
            emailService.configure({
              provider,
              authType: 'oauth2',
              email: result.email,
              secret: result.tokens.refreshToken,
            });
            logger.info('OAuth2 connected successfully', { provider, email: result.email });
            return { success: true, email: result.email };
          }
          return { success: false, error: result.error || 'Connection failed' };
        }

        if (provider === 'icloud' || provider === 'yahoo' || provider === 'aol') {
          const email = input?.email?.trim() || '';
          const appPassword = input?.appPassword?.trim() || '';
          if (!email || !appPassword) {
            return {
              success: false,
              error: `${provider} requires an email and app-specific password.`,
            };
          }
          dbManager.saveEmailOAuth2Config(provider, 'appPassword', email, appPassword);
          emailService.configure({
            provider,
            authType: 'appPassword',
            email,
            secret: appPassword,
          });
          logger.info('App password provider connected successfully', { provider, email });
          return { success: true, email };
        }

        return { success: false, error: `Unsupported provider: ${provider}` };
      } catch (error) {
        logger.error('Failed to connect email provider', error);
        return createErrorResponse(error);
      }
    }
  );

  /**
   * Disconnect the Gmail account (revoke token and clear config)
   */
  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_DISCONNECT, async () => {
    try {
      ensureUnlocked();
      logger.info('Disconnecting email account');
      const config = dbManager.getEmailOAuth2Config();
      const provider = (config?.provider || 'gmail') as EmailProvider;
      if (config?.secret && provider === 'gmail') {
        await revokeToken('gmail', config.secret);
      }
      if (config?.secret && provider === 'microsoft') {
        await revokeToken('microsoft', config.secret);
      }
      dbManager.clearEmailOAuth2Config();
      emailService.disconnect();
      logger.info('Email account disconnected', { provider });
      return { success: true };
    } catch (error) {
      logger.error('Failed to disconnect email account', error);
      return createErrorResponse(error);
    }
  });

  /**
   * Test email configuration by verifying the SMTP connection
   */
  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_TEST, async () => {
    try {
      ensureUnlocked();
      logger.info('Testing email configuration');
      if (!emailService.isConfigured()) {
        const connectionConfig = mapDbConfigToConnectionConfig(dbManager.getEmailOAuth2Config());
        if (!connectionConfig) {
          return { success: false, error: 'Email not configured' };
        }
        emailService.configure(connectionConfig);
      }
      return await emailService.testConnection();
    } catch (error) {
      logger.error('Failed to test email config', error);
      return createErrorResponse(error);
    }
  });

  /**
   * Send an email with optional PDF attachment.
   * Appends the user's Gmail signature if configured and available.
   */
  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_SEND, async (_event, input: SendEmailInput) => {
    try {
      ensureUnlocked();
      logger.info('Sending email', { to: input.to, subject: input.subject });
      if (!emailService.isConfigured()) {
        const connectionConfig = mapDbConfigToConnectionConfig(dbManager.getEmailOAuth2Config());
        if (!connectionConfig) {
          return { success: false, error: 'Email not configured' };
        }
        emailService.configure(connectionConfig);
      }
      const config = mapDbConfigToConnectionConfig(dbManager.getEmailOAuth2Config());
      let finalInput: SendEmailInput = input;

      const useGmailSignature = dbManager.getMetaValue('emailUseGmailSignature') !== 'false';
      const encryptedCustomSignature = dbManager.getMetaValue('emailCustomSignature');
      const customSignature = encryptedCustomSignature
        ? decryptText(encryptedCustomSignature).trim()
        : undefined;

      if (
        config &&
        useGmailSignature &&
        config.provider === 'gmail' &&
        config.authType === 'oauth2'
      ) {
        const signature = await fetchGmailSignature(config.email, config.secret);
        if (signature) {
          const textSignature = signature
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"');
          finalInput = {
            ...input,
            body: `${input.body.trim()}\n\n\n${textSignature}`,
            html: `<div style="white-space: pre-wrap">${escapeHtml(input.body)}</div><div style="margin-top: 1.5em">${signature}</div>`,
          };
        }
      } else if (customSignature) {
        const safeSignature = escapeHtml(customSignature).replace(/\n/g, '<br>');
        finalInput = {
          ...input,
          body: `${input.body.trim()}\n\n\n${customSignature}`,
          html: `<div style="white-space: pre-wrap">${escapeHtml(input.body)}</div><div style="margin-top: 1.5em; white-space: pre-wrap">${safeSignature}</div>`,
        };
      }

      const result = await emailService.sendEmail(finalInput);

      // If patient had no email, save the address we sent to
      if (result.success && input.patientId && input.to?.trim()) {
        try {
          const patient = dbManager.getPatientById(input.patientId);
          if (patient && !patient.email?.trim()) {
            dbManager.updatePatient(input.patientId, { email: input.to.trim() });
            auditService.log('update', 'patient', input.patientId, 'Email saved from send');
            logger.info('Saved recipient email to patient', {
              patientId: input.patientId,
              email: input.to.trim(),
            });
          }
        } catch (err) {
          logger.warn('Could not save email to patient', {
            error: err,
            patientId: input.patientId,
          });
        }
      }

      return result;
    } catch (error) {
      logger.error('Failed to send email', error);
      return createErrorResponse(error);
    }
  });
}
