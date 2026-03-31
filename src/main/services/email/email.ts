/**
 * Email service for sending invoices and quotes with multiple providers.
 */

import fs from 'node:fs';
import path from 'node:path';

import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import type {
  EmailConnectionConfig,
  EmailProvider,
  SendEmailInput,
  EmailResult,
} from '../../../shared/types/email';
import { logger } from '../../utils/logger';

import { getOAuth2ClientCredentials } from './oauth2';

class EmailService {
  private transporter: Transporter | null = null;
  private currentEmail: string | null = null;
  private currentProvider: EmailProvider | null = null;

  /**
   * Configure the transporter with OAuth2 credentials.
   */
  configure(config: EmailConnectionConfig): void {
    const transportConfig = this.createTransportConfig(config);
    this.currentEmail = config.email;
    this.currentProvider = config.provider;
    this.transporter = nodemailer.createTransport(transportConfig as nodemailer.TransportOptions);
    logger.info('Email service configured', { provider: config.provider });
  }

  private createTransportConfig(config: EmailConnectionConfig) {
    if (config.authType === 'appPassword') {
      if (config.provider === 'icloud') {
        return {
          host: 'smtp.mail.me.com',
          port: 587,
          secure: false,
          auth: {
            user: config.email,
            pass: config.secret,
          },
        };
      }

      if (config.provider === 'yahoo' || config.provider === 'aol') {
        return {
          host: 'smtp.mail.yahoo.com',
          port: 465,
          secure: true,
          auth: {
            user: config.email,
            pass: config.secret,
          },
        };
      }

      throw new Error(`App password auth is not supported for provider: ${config.provider}`);
    }

    const oauthProvider = config.provider === 'microsoft' ? 'microsoft' : 'gmail';
    const credentials = getOAuth2ClientCredentials(oauthProvider);
    if (oauthProvider === 'microsoft') {
      return {
        host: 'smtp-mail.outlook.com',
        port: 587,
        secure: false,
        auth: {
          type: 'OAuth2',
          user: config.email,
          clientId: credentials.clientId,
          clientSecret: credentials.clientSecret,
          refreshToken: config.secret,
          accessUrl: credentials.tokenUrl,
        },
      };
    }

    return {
      service: 'gmail',
      auth: {
        type: 'OAuth2',
        user: config.email,
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        refreshToken: config.secret,
      },
    };
  }

  /**
   * Check if the email service is configured.
   */
  isConfigured(): boolean {
    return this.transporter !== null && this.currentEmail !== null;
  }

  /**
   * Get the currently configured email address.
   */
  getEmail(): string | null {
    return this.currentEmail;
  }

  /**
   * Clear the current configuration (disconnect).
   */
  disconnect(): void {
    this.transporter = null;
    this.currentEmail = null;
    this.currentProvider = null;
    logger.info('Email service disconnected');
  }

  /**
   * Test the current configuration by verifying the SMTP connection.
   */
  async testConnection(): Promise<EmailResult> {
    if (!this.transporter) {
      return { success: false, error: 'Email service not configured' };
    }

    try {
      await this.transporter.verify();
      logger.info('Email connection test successful');
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Email connection test failed', error);

      // If the error is about an invalid grant, the refresh token may be revoked
      if (
        message.includes('invalid_grant') ||
        message.includes('Token has been expired or revoked')
      ) {
        return {
          success: false,
          error: 'Token expired or revoked. Please reconnect your account.',
        };
      }

      return { success: false, error: message };
    }
  }

  /**
   * Send an email with an optional PDF attachment.
   */
  async sendEmail(input: SendEmailInput): Promise<EmailResult> {
    if (!this.transporter || !this.currentEmail) {
      return { success: false, error: 'Email service not configured' };
    }

    try {
      const mailOptions: nodemailer.SendMailOptions = {
        from: this.currentEmail,
        to: input.to,
        subject: input.subject,
        text: input.body,
        ...(input.html && { html: input.html }),
      };

      // Attach PDF if provided
      if (input.attachmentPath && fs.existsSync(input.attachmentPath)) {
        const filename = input.attachmentName || path.basename(input.attachmentPath);
        mailOptions.attachments = [
          {
            filename,
            path: input.attachmentPath,
          },
        ];
      }

      await this.transporter.sendMail(mailOptions);
      logger.info('Email sent successfully', { to: input.to, subject: input.subject });
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Failed to send email', error, { to: input.to });
      return { success: false, error: message };
    }
  }
}

export const emailService = new EmailService();
