/**
 * Email service for sending invoices and quotes via Gmail.
 *
 * Uses nodemailer with OAuth2 authentication.
 * The user authenticates via Google's OAuth2 consent screen in their browser,
 * and the app stores the refresh token to send emails on their behalf.
 */

import fs from 'node:fs';
import path from 'node:path';

import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import type { SendEmailInput, EmailResult } from '../../../shared/types/email';
import { logger } from '../../utils/logger';

import { refreshAccessToken, CLIENT_ID, CLIENT_SECRET } from './oauth2';

interface OAuth2Config {
  email: string;
  refreshToken: string;
}

class EmailService {
  private transporter: Transporter | null = null;
  private currentEmail: string | null = null;

  /**
   * Configure the transporter with OAuth2 credentials.
   */
  configure(config: OAuth2Config): void {
    this.currentEmail = config.email;
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        type: 'OAuth2',
        user: config.email,
        clientId: CLIENT_ID,
        clientSecret: CLIENT_SECRET,
        refreshToken: config.refreshToken,
      },
    });
    logger.info('Email service configured with OAuth2');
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
          error: 'Token expired or revoked. Please reconnect your Gmail account.',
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
