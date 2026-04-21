/**
 * Email domain types
 */

export interface EmailConfigStatus {
  connected: boolean;
  email?: string;
  provider?: EmailProvider;
}

export type EmailProvider = 'gmail' | 'microsoft' | 'icloud' | 'yahoo' | 'aol';

export type EmailAuthType = 'oauth2' | 'appPassword';

export interface EmailConnectionConfig {
  provider: EmailProvider;
  authType: EmailAuthType;
  email: string;
  secret: string;
}

export interface ConnectEmailInput {
  provider: EmailProvider;
  email?: string;
  appPassword?: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
  html?: string;
  attachmentPath?: string;
  attachmentName?: string;
  patientId?: number;
  patientDisplayName?: string;
  documentType?: 'invoice' | 'quote';
  documentIdentifier?: string;
  fromName?: string;
  replyTo?: string;
  strictCompatibilityMode?: boolean;
}

export interface EmailResult {
  success: boolean;
  error?: string;
}

export interface EmailTemplates {
  invoice?: { subject: string; body: string };
  quote?: { subject: string; body: string };
}
