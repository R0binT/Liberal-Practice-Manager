/**
 * Email domain types
 */

export interface EmailConfigStatus {
  connected: boolean;
  email?: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
  html?: string;
  attachmentPath?: string;
  attachmentName?: string;
  patientId?: number;
}

export interface EmailResult {
  success: boolean;
  error?: string;
}

export interface EmailTemplates {
  invoice?: { subject: string; body: string };
  quote?: { subject: string; body: string };
}
