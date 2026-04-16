import type {
  ConnectEmailInput,
  EmailConfigStatus,
  EmailResult,
  EmailTemplates,
  SendEmailInput,
} from '../../shared/types/email';

/** Matches preload `email.getConfig()` (extends shared status with renderer-only fields). */
export type EmailConfigForRenderer = EmailConfigStatus & {
  readonly oauthConfigured?: boolean;
  readonly useGmailSignature?: boolean;
  readonly customSignature?: string;
};

export const getEmailConfig = async (): Promise<EmailConfigForRenderer> =>
  window.electronAPI.email.getConfig();

export type ConnectEmailResult = { success: boolean; email?: string; error?: string };

export type DisconnectEmailResult = { success: boolean; error?: string };

export const connectEmail = async (input: ConnectEmailInput): Promise<ConnectEmailResult> =>
  window.electronAPI.email.connect(input);

export const disconnectEmail = async (): Promise<DisconnectEmailResult> =>
  window.electronAPI.email.disconnect();

export const testEmail = async (): Promise<EmailResult> => window.electronAPI.email.test();

export const sendEmail = async (input: SendEmailInput): Promise<EmailResult> =>
  window.electronAPI.email.send(input);

export const getEmailTemplates = async (): Promise<EmailTemplates> =>
  window.electronAPI.email.getTemplates();

export const saveEmailTemplates = async (
  templates: EmailTemplates
): Promise<{ success: boolean }> => window.electronAPI.email.saveTemplates(templates);

export const setEmailUseGmailSignature = async (use: boolean): Promise<{ success: boolean }> =>
  window.electronAPI.email.setUseGmailSignature(use);

export const setEmailCustomSignature = async (signature: string): Promise<{ success: boolean }> =>
  window.electronAPI.email.setCustomSignature(signature);
