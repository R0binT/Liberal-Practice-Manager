/**
 * Email domain types
 */

/**
 * Email configuration status returned to the renderer.
 * The refresh token is never exposed to the renderer for security.
 */
export interface EmailConfigStatus {
  connected: boolean;
  email?: string;
}

/**
 * Input for sending an email with an attachment
 */
export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
  /** Optional HTML body (when provided with body, multipart/alternative is used) */
  html?: string;
  attachmentPath?: string;
  attachmentName?: string;
}

/**
 * Result of an email operation
 */
export interface EmailResult {
  success: boolean;
  error?: string;
}
