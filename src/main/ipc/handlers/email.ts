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

import type { SendEmailInput } from '../../../shared/types/email';
import { IPC_CHANNELS } from '../../config/constants';
import { dbManager } from '../../services/data';
import { emailService } from '../../services/email/email';
import { fetchGmailSignature } from '../../services/email/gmail-api';
import { startOAuth2Flow, revokeToken, isOAuth2Configured } from '../../services/email/oauth2';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';

export function registerEmailHandlers(): void {
  /**
   * Get email configuration status (connected account email, never the tokens)
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_GET_CONFIG, async () => {
    try {
      logger.debug('Getting email config');
      const config = dbManager.getEmailOAuth2Config();
      if (!config) {
        return { connected: false, oauthConfigured: isOAuth2Configured() };
      }
      return {
        connected: true,
        email: config.email,
        oauthConfigured: isOAuth2Configured(),
      };
    } catch (error) {
      logger.error('Failed to get email config', error);
      throw error;
    }
  });

  /**
   * Start the Gmail OAuth2 connection flow.
   * Opens the user's browser to Google's consent screen.
   */
  ipcMain.handle(IPC_CHANNELS.EMAIL_CONNECT, async () => {
    try {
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

      if (config) {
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
            body: `${input.body.trim()}\n\n${textSignature}`,
            html: `<div style="white-space: pre-wrap">${escapeHtml(input.body)}</div>\n<div>${signature}</div>`,
          };
        }
      }

      return await emailService.sendEmail(finalInput);
    } catch (error) {
      logger.error('Failed to send email', error);
      return createErrorResponse(error);
    }
  });
}
