/**
 * IPC handlers for email operations (Gmail OAuth2)
 */

import { ipcMain } from 'electron';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

import type { EmailTemplates, SendEmailInput } from '../../../shared/types/email';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { emailService } from '../../services/email/email';
import { fetchGmailSignature } from '../../services/email/gmail-api';
import { startOAuth2Flow, revokeToken, isOAuth2Configured } from '../../services/email/oauth2';
import { decryptText, encryptText, ensureUnlocked } from '../../services/security';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';

export function registerEmailHandlers(): void {
  /**
   * Get email configuration status (connected account email, never the tokens)
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_GET_CONFIG, async () => {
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
          oauthConfigured: isOAuth2Configured(),
          useGmailSignature: useGmailSignatureSetting,
          customSignature,
        };
      }
      return {
        connected: true,
        email: config.email,
        oauthConfigured: isOAuth2Configured(),
        useGmailSignature: useGmailSignatureSetting,
        customSignature,
      };
    } catch (error) {
      logger.error('Failed to get email config', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.EMAIL_SET_USE_GMAIL_SIGNATURE, async (_event, use: boolean) => {
    try {
      ensureUnlocked();
      dbManager.setMetaValue('emailUseGmailSignature', use ? 'true' : 'false');
      return { success: true };
    } catch (error) {
      logger.error('Failed to set use Gmail signature', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE, async (_event, signature: string) => {
    try {
      ensureUnlocked();
      dbManager.setMetaValue('emailCustomSignature', encryptText(signature ?? ''));
      return { success: true };
    } catch (error) {
      logger.error('Failed to set custom signature', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.EMAIL_GET_TEMPLATES, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting email templates');
      return dbManager.getEmailTemplates();
    } catch (error) {
      logger.error('Failed to get email templates', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.EMAIL_SAVE_TEMPLATES, async (_event, templates: EmailTemplates) => {
    try {
      ensureUnlocked();
      dbManager.saveEmailTemplates(templates);
      return { success: true };
    } catch (error) {
      logger.error('Failed to save email templates', error);
      throw error;
    }
  });

  /**
   * Start the Gmail OAuth2 connection flow.
   * Opens the user's browser to Google's consent screen.
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_CONNECT, async () => {
    try {
      ensureUnlocked();
      logger.info('Starting Gmail OAuth2 connection flow');
      const result = await startOAuth2Flow();

      if (result.success && result.email && result.tokens) {
        // Store the refresh token + email in the database
        dbManager.saveEmailOAuth2Config(result.email, result.tokens.refreshToken);

        // Configure the email service
        emailService.configure({
          email: result.email,
          refreshToken: result.tokens.refreshToken,
        });

        logger.info('Gmail OAuth2 connected successfully', { email: result.email });
        return { success: true, email: result.email };
      }

      return { success: false, error: result.error || 'Connection failed' };
    } catch (error) {
      logger.error('Failed to connect Gmail', error);
      return createErrorResponse(error);
    }
  });

  /**
   * Disconnect the Gmail account (revoke token and clear config)
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_DISCONNECT, async () => {
    try {
      ensureUnlocked();
      logger.info('Disconnecting Gmail account');
      const config = dbManager.getEmailOAuth2Config();

      // Revoke the refresh token at Google's end (best-effort)
      if (config?.refreshToken) {
        await revokeToken(config.refreshToken);
      }

      // Clear local config
      dbManager.clearEmailOAuth2Config();
      emailService.disconnect();

      logger.info('Gmail account disconnected');
      return { success: true };
    } catch (error) {
      logger.error('Failed to disconnect Gmail', error);
      return createErrorResponse(error);
    }
  });

  /**
   * Test email configuration by verifying the SMTP connection
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_TEST, async () => {
    try {
      ensureUnlocked();
      logger.info('Testing email configuration');
      if (!emailService.isConfigured()) {
        const config = dbManager.getEmailOAuth2Config();
        if (!config) {
          return { success: false, error: 'Email not configured' };
        }
        emailService.configure(config);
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
  ipcMain.handle(IPC_CHANNELS.EMAIL_SEND, async (_event, input: SendEmailInput) => {
    try {
      ensureUnlocked();
      logger.info('Sending email', { to: input.to, subject: input.subject });
      if (!emailService.isConfigured()) {
        const config = dbManager.getEmailOAuth2Config();
        if (!config) {
          return { success: false, error: 'Email not configured' };
        }
        emailService.configure(config);
      }

      const config = dbManager.getEmailOAuth2Config();
      let finalInput: SendEmailInput = input;

      const useGmailSignature = dbManager.getMetaValue('emailUseGmailSignature') !== 'false';
      const encryptedCustomSignature = dbManager.getMetaValue('emailCustomSignature');
      const customSignature = encryptedCustomSignature
        ? decryptText(encryptedCustomSignature).trim()
        : undefined;

      if (config && useGmailSignature) {
        const signature = await fetchGmailSignature(config.email, config.refreshToken);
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
