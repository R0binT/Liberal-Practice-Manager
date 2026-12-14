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

const NON_FILENAME_CHARS = /[<>:"/\\|?*]/g;
const MULTIPLE_SPACES = /\s+/g;

function sanitizeFileNamePart(text: string): string {
  return text
    .replace(NON_FILENAME_CHARS, ' ')
    .replace(MULTIPLE_SPACES, ' ')
    .trim()
    .replace(/\s/g, '-')
    .slice(0, 64);
}

function ensureAttachmentName(
  attachmentName: string | undefined,
  documentType: 'invoice' | 'quote' | undefined,
  documentIdentifier: string | undefined,
  patientDisplayName: string | undefined
): string | undefined {
  if (!attachmentName?.trim()) {
    return undefined;
  }
  const safeIdentifier = sanitizeFileNamePart(documentIdentifier ?? '');
  const safePatient = sanitizeFileNamePart(patientDisplayName ?? '');
  if (!documentType || !safeIdentifier) {
    return attachmentName;
  }
  const prefix = documentType === 'invoice' ? 'invoice' : 'quote';
  const suffix = safePatient ? `-${safePatient}` : '';
  return `${prefix}-${safeIdentifier}${suffix}.pdf`;
}

function appendDeliverabilityContext(
  body: string,
  context: {
    readonly documentType?: 'invoice' | 'quote';
    readonly documentIdentifier?: string;
    readonly patientDisplayName?: string;
  }
): string {
  const lines: string[] = [];
  if (context.documentType && context.documentIdentifier) {
    const referenceLabel = context.documentType === 'invoice' ? 'Invoice' : 'Quote';
    lines.push(`Reference: ${referenceLabel} ${context.documentIdentifier}`);
  }
  if (context.patientDisplayName) {
    lines.push(`Patient: ${context.patientDisplayName}`);
  }
  lines.push(`Generated on: ${new Date().toLocaleDateString('fr-FR')}`);
  const contextBlock = lines.join('\n');
  return `${body.trim()}\n\n---\n${contextBlock}`;
}

import { CommercialFeatureKey } from '../../../shared/types';
import type {
  ConnectEmailInput,
  EmailConnectionConfig,
  EmailProvider,
  EmailTemplates,
  SendEmailInput,
} from '../../../shared/types/email';
import { emailService } from '../../adapters/email/email';
import { fetchGmailSignature } from '../../adapters/email/gmail-api';
import { startOAuth2Flow, revokeToken, isOAuth2Configured } from '../../adapters/email/oauth2';
import { ensureEntitled, ensureUnlocked } from '../../adapters/security';
import { emailPatientContactUseCases } from '../../composition/email-patient-contact-use-cases-instance';
import { emailPreferencesUseCases } from '../../composition/email-preferences-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { createErrorResponse, rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerEmailHandlers(): void {
  function mapDbConfigToConnectionConfig(
    config: ReturnType<typeof persistence.getEmailOAuth2Config>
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

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_GET_CONFIG, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      await persistence.ensureInitialized();
      logger.debug('Getting email config');
      const { useGmailSignature, customSignaturePlain } =
        emailPreferencesUseCases.getSignatureSettings();
      const config = persistence.getEmailOAuth2Config();
      if (!config) {
        return {
          connected: false,
          oauthConfigured: true,
          useGmailSignature,
          customSignature: customSignaturePlain,
        };
      }
      const provider = (config.provider || 'gmail') as EmailProvider;
      return {
        connected: true,
        email: config.email,
        provider,
        oauthConfigured: isOAuth2Configured(provider),
        useGmailSignature,
        customSignature: customSignaturePlain,
      };
    } catch (error) {
      logger.error('Failed to get email config', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SET_USE_GMAIL_SIGNATURE,
    async (_event, use: boolean) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await persistence.ensureInitialized();
        emailPreferencesUseCases.setUseGmailSignature(use);
        return { success: true };
      } catch (error) {
        logger.error('Failed to set use Gmail signature', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SET_CUSTOM_SIGNATURE,
    async (_event, signature: string) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await persistence.ensureInitialized();
        emailPreferencesUseCases.setCustomSignaturePlaintext(signature ?? '');
        return { success: true };
      } catch (error) {
        logger.error('Failed to set custom signature', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_GET_TEMPLATES, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      await persistence.ensureInitialized();
      logger.debug('Getting email templates');
      return emailPreferencesUseCases.getEmailTemplates();
    } catch (error) {
      logger.error('Failed to get email templates', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_SAVE_TEMPLATES,
    async (_event, templates: EmailTemplates) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await persistence.ensureInitialized();
        emailPreferencesUseCases.saveEmailTemplates(templates);
        return { success: true };
      } catch (error) {
        logger.error('Failed to save email templates', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.EMAIL_CONNECT,
    async (_event, input: ConnectEmailInput) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await persistence.ensureInitialized();
        const provider = input?.provider || 'gmail';
        logger.info('Starting email connection flow', { provider });

        if (isOAuthProvider(provider)) {
          const result = await startOAuth2Flow(provider);
          if (result.success && result.email && result.tokens) {
            persistence.saveEmailOAuth2Config(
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
          persistence.saveEmailOAuth2Config(provider, 'appPassword', email, appPassword);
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

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_DISCONNECT, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      await persistence.ensureInitialized();
      logger.info('Disconnecting email account');
      const config = persistence.getEmailOAuth2Config();
      const provider = (config?.provider || 'gmail') as EmailProvider;
      if (config?.secret && provider === 'gmail') {
        await revokeToken('gmail', config.secret);
      }
      if (config?.secret && provider === 'microsoft') {
        await revokeToken('microsoft', config.secret);
      }
      persistence.clearEmailOAuth2Config();
      emailService.disconnect();
      logger.info('Email account disconnected', { provider });
      return { success: true };
    } catch (error) {
      logger.error('Failed to disconnect email account', error);
      return createErrorResponse(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_TEST, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      await persistence.ensureInitialized();
      logger.info('Testing email configuration');
      if (!emailService.isConfigured()) {
        const connectionConfig = mapDbConfigToConnectionConfig(persistence.getEmailOAuth2Config());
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

  handleFromTrustedRenderer(IPC_CHANNELS.EMAIL_SEND, async (_event, input: SendEmailInput) => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      await persistence.ensureInitialized();
      logger.info('Sending email', { to: input.to, subject: input.subject });
      if (!emailService.isConfigured()) {
        const connectionConfig = mapDbConfigToConnectionConfig(persistence.getEmailOAuth2Config());
        if (!connectionConfig) {
          return { success: false, error: 'Email not configured' };
        }
        emailService.configure(connectionConfig);
      }
      const config = mapDbConfigToConnectionConfig(persistence.getEmailOAuth2Config());
      let finalInput: SendEmailInput = input;
      const practitionerName = persistence.getPractitioner()?.name?.trim();
      const patientFromId = input.patientId
        ? persistence.getPatientById(input.patientId)
        : undefined;
      const resolvedPatientName =
        input.patientDisplayName?.trim() ||
        (patientFromId ? `${patientFromId.firstName} ${patientFromId.lastName}`.trim() : undefined);
      const enrichedBody = appendDeliverabilityContext(input.body, {
        documentType: input.documentType,
        documentIdentifier: input.documentIdentifier,
        patientDisplayName: resolvedPatientName,
      });
      const normalizedAttachmentName = ensureAttachmentName(
        input.attachmentName,
        input.documentType,
        input.documentIdentifier,
        resolvedPatientName
      );
      finalInput = {
        ...input,
        body: enrichedBody,
        attachmentName: normalizedAttachmentName ?? input.attachmentName,
        patientDisplayName: resolvedPatientName,
        fromName: input.fromName?.trim() || practitionerName || undefined,
        replyTo: input.replyTo?.trim() || config?.email,
      };

      const { useGmailSignature, customSignaturePlain } =
        emailPreferencesUseCases.getSignatureSettings();
      const customSignature = customSignaturePlain.trim();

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
            ...finalInput,
            body: `${finalInput.body.trim()}\n\n\n${textSignature}`,
            html: `<div style="white-space: pre-wrap">${escapeHtml(finalInput.body)}</div><div style="margin-top: 1.5em">${signature}</div>`,
          };
        }
      } else if (customSignature) {
        const safeSignature = escapeHtml(customSignature).replace(/\n/g, '<br>');
        finalInput = {
          ...finalInput,
          body: `${finalInput.body.trim()}\n\n\n${customSignature}`,
          html: `<div style="white-space: pre-wrap">${escapeHtml(finalInput.body)}</div><div style="margin-top: 1.5em; white-space: pre-wrap">${safeSignature}</div>`,
        };
      } else if (!finalInput.html) {
        finalInput = {
          ...finalInput,
          html: `<div style="white-space: pre-wrap">${escapeHtml(finalInput.body)}</div>`,
        };
      }

      const result = await emailService.sendEmail(finalInput);

      if (result.success && input.patientId && input.to?.trim()) {
        try {
          const didSave = emailPatientContactUseCases.persistRecipientEmailIfPatientHasNoEmail(
            input.patientId,
            input.to
          );
          if (didSave) {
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
