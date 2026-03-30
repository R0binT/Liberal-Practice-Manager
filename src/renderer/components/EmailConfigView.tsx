import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  EMAIL_CONFIG_TEMPLATES_LAYOUT,
  EMAIL_CONFIG_TEMPLATES_SECTION,
  EMAIL_CONFIG_VARIABLES_SECTION,
  FORM_ACTIONS,
  FORM_CARD,
  FORM_CONTROL,
  FORM_GROUP,
  FORM_PAGE_BG,
  FORM_SECTION,
  FORM_SECTION_TITLE,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { EmailTemplates } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Button } from './shared';

const EmailConfigView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();

  // Email connection state
  const [emailConnected, setEmailConnected] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [isConnectingEmail, setIsConnectingEmail] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(true);
  const [useGmailSignature, setUseGmailSignatureState] = useState(true);
  const [customSignature, setCustomSignatureState] = useState('');
  const [isSavingCustomSignature, setIsSavingCustomSignature] = useState(false);

  // Template state
  const [activeTemplateTab, setActiveTemplateTab] = useState<'invoice' | 'quote'>('invoice');
  const [invoiceSubject, setInvoiceSubject] = useState('');
  const [invoiceBody, setInvoiceBody] = useState('');
  const [quoteSubject, setQuoteSubject] = useState('');
  const [quoteBody, setQuoteBody] = useState('');
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);

  const loadEmailConfig = useCallback(async () => {
    try {
      const config = await window.electronAPI.email.getConfig();
      if (config) {
        setEmailConnected(config.connected);
        setEmailAddress(config.email || '');
        setOauthConfigured(config.oauthConfigured !== false);
        setUseGmailSignatureState(config.useGmailSignature !== false);
        setCustomSignatureState(config.customSignature ?? '');
      }
    } catch (error) {
      console.error('Error loading email config:', error);
    }
  }, []);

  const handleUseGmailSignatureChange = async (checked: boolean) => {
    setUseGmailSignatureState(checked);
    try {
      await window.electronAPI.email.setUseGmailSignature(checked);
      showSuccess(t('emailConfig.signatureSettingSaved'));
    } catch (error) {
      console.error('Error saving signature setting:', error);
      setUseGmailSignatureState(!checked);
      showError(t('emailConfig.signatureSettingSaveError'));
    }
  };

  const handleSaveCustomSignature = async () => {
    setIsSavingCustomSignature(true);
    try {
      await window.electronAPI.email.setCustomSignature(customSignature);
      showSuccess(t('emailConfig.signatureSettingSaved'));
    } catch (error) {
      console.error('Error saving custom signature:', error);
      showError(t('emailConfig.signatureSettingSaveError'));
    } finally {
      setIsSavingCustomSignature(false);
    }
  };

  const loadTemplates = useCallback(async () => {
    try {
      const templates = await window.electronAPI.email.getTemplates();
      setInvoiceSubject(
        templates.invoice?.subject ??
          t('email.defaultInvoiceSubject', { identifier: '{{identifier}}' })
      );
      setInvoiceBody(
        templates.invoice?.body ??
          t('email.defaultInvoiceBody', {
            name: '{{name}}',
            firstName: '{{firstName}}',
            lastName: '{{lastName}}',
            identifier: '{{identifier}}',
            amount: '{{amount}}',
          })
      );
      setQuoteSubject(
        templates.quote?.subject ?? t('email.defaultQuoteSubject', { identifier: '{{identifier}}' })
      );
      setQuoteBody(
        templates.quote?.body ??
          t('email.defaultQuoteBody', {
            name: '{{name}}',
            firstName: '{{firstName}}',
            lastName: '{{lastName}}',
            identifier: '{{identifier}}',
            amount: '{{amount}}',
          })
      );
    } catch (error) {
      console.error('Error loading email templates:', error);
    }
  }, [t]);

  useEffect(() => {
    loadEmailConfig();
    loadTemplates();
  }, [loadEmailConfig, loadTemplates]);

  const handleConnectGmail = async () => {
    setIsConnectingEmail(true);
    try {
      const result = await window.electronAPI.email.connect();
      if (result.success && result.email) {
        showSuccess(t('email.connectSuccess', { email: result.email }));
        setEmailConnected(true);
        setEmailAddress(result.email);
      } else {
        showError(t('email.connectError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error connecting Gmail:', error);
      showError(t('email.connectError', { error: String(error) }));
    } finally {
      setIsConnectingEmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    try {
      const result = await window.electronAPI.email.disconnect();
      if (result.success) {
        showSuccess(t('email.disconnectSuccess'));
        setEmailConnected(false);
        setEmailAddress('');
      } else {
        showError(t('email.disconnectError'));
      }
    } catch (error) {
      console.error('Error disconnecting Gmail:', error);
      showError(t('email.disconnectError'));
    }
  };

  const handleTestEmail = async () => {
    setIsTestingEmail(true);
    try {
      const result = await window.electronAPI.email.test();
      if (result.success) {
        showSuccess(t('email.testSuccess'));
      } else {
        showError(t('email.testError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error testing email:', error);
      showError(t('email.testError', { error: String(error) }));
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleSaveTemplates = async () => {
    setIsSavingTemplates(true);
    try {
      const templates: EmailTemplates = {};
      if (invoiceSubject.trim() || invoiceBody.trim()) {
        templates.invoice = {
          subject: invoiceSubject.trim(),
          body: invoiceBody.trim(),
        };
      }
      if (quoteSubject.trim() || quoteBody.trim()) {
        templates.quote = {
          subject: quoteSubject.trim(),
          body: quoteBody.trim(),
        };
      }
      await window.electronAPI.email.saveTemplates(templates);
      showSuccess(t('emailConfig.templatesSaved'));
    } catch (error) {
      console.error('Error saving templates:', error);
      showError(t('emailConfig.templatesSaveError'));
    } finally {
      setIsSavingTemplates(false);
    }
  };

  return (
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <div>
          <h2 className={VIEW_HEADER_TITLE}>{t('emailConfig.title')}</h2>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              marginTop: '0.5rem',
              fontSize: '0.95rem',
            }}
          >
            {t('emailConfig.description')}
          </p>
        </div>
      </div>

      {/* Google account connection section */}
      <div className={cn(FORM_CARD, FORM_PAGE_BG)}>
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('email.configTitle')}</h3>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              fontSize: '0.9rem',
              marginBottom: '1rem',
            }}
          >
            {t('email.configDescription')}
          </p>

          {emailConnected ? (
            <>
              <div className="email-config-status email-config-status--active">
                ✓ {t('email.configActive', { email: emailAddress })}
              </div>
              <div className="email-signature-info-box">
                <span className="email-signature-info-icon" aria-hidden="true">
                  ⚠️
                </span>
                <div className="email-signature-info-content">
                  <p style={{ margin: 0 }}>{t('email.signatureInfo')}</p>
                  <label className="email-signature-info-checkbox">
                    <input
                      type="checkbox"
                      checked={useGmailSignature}
                      onChange={e => handleUseGmailSignatureChange(e.target.checked)}
                    />
                    <span>{t('email.useGmailSignature')}</span>
                  </label>
                </div>
              </div>

              {!useGmailSignature && (
                <div className={cn(FORM_GROUP, 'mt-4')}>
                  <label htmlFor="email-custom-signature">
                    {t('emailConfig.customSignatureLabel')}
                  </label>
                  <textarea
                    id="email-custom-signature"
                    className={FORM_CONTROL}
                    value={customSignature}
                    onChange={e => setCustomSignatureState(e.target.value)}
                    placeholder={t('emailConfig.customSignaturePlaceholder')}
                    rows={4}
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    className="mt-2"
                    onClick={handleSaveCustomSignature}
                    disabled={isSavingCustomSignature}
                  >
                    {isSavingCustomSignature
                      ? t('common.loading')
                      : '💾 ' + t('emailConfig.saveCustomSignature')}
                  </Button>
                </div>
              )}

              <div className={cn(FORM_ACTIONS, 'gap-3')}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleTestEmail}
                  disabled={isTestingEmail}
                >
                  {isTestingEmail ? t('email.testing') : t('email.testConnection')}
                </Button>
                <Button type="button" variant="danger" onClick={handleDisconnectGmail}>
                  {t('email.disconnect')}
                </Button>
              </div>
            </>
          ) : (
            <>
              {!oauthConfigured && (
                <div
                  className="email-config-status email-config-status--warning"
                  style={{ marginBottom: '1rem' }}
                >
                  {t('email.oauthNotConfigured')}
                </div>
              )}
              <div className={FORM_ACTIONS}>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleConnectGmail}
                  disabled={isConnectingEmail || !oauthConfigured}
                >
                  {isConnectingEmail ? t('email.connecting') : t('email.connectGmail')}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Email templates + Variables side by side */}
      <div className={cn(FORM_CARD, FORM_PAGE_BG, EMAIL_CONFIG_TEMPLATES_LAYOUT, 'mt-8')}>
        <div className={cn(FORM_SECTION, EMAIL_CONFIG_TEMPLATES_SECTION)}>
          <h3 className={FORM_SECTION_TITLE}>{t('emailConfig.templatesTitle')}</h3>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              fontSize: '0.9rem',
              marginBottom: '1rem',
            }}
          >
            {t('emailConfig.templatesDescription')}
          </p>
          <div className="email-config-tabs">
            <button
              type="button"
              className={`email-config-tab ${activeTemplateTab === 'invoice' ? 'active' : ''}`}
              onClick={() => setActiveTemplateTab('invoice')}
            >
              {t('emailConfig.invoiceTemplate')}
            </button>
            <button
              type="button"
              className={`email-config-tab ${activeTemplateTab === 'quote' ? 'active' : ''}`}
              onClick={() => setActiveTemplateTab('quote')}
            >
              {t('emailConfig.quoteTemplate')}
            </button>
          </div>

          {/* Invoice template */}
          {activeTemplateTab === 'invoice' && (
            <div className="email-template-block">
              <div className={FORM_GROUP}>
                <label htmlFor="invoice-subject">
                  {t('email.subject')} ({t('emailConfig.invoiceLabel')})
                </label>
                <input
                  type="text"
                  id="invoice-subject"
                  className={FORM_CONTROL}
                  value={invoiceSubject}
                  onChange={e => setInvoiceSubject(e.target.value)}
                  placeholder={t('email.defaultInvoiceSubject', { identifier: '{{identifier}}' })}
                />
              </div>
              <div className={FORM_GROUP}>
                <label htmlFor="invoice-body">
                  {t('email.body')} ({t('emailConfig.invoiceLabel')})
                </label>
                <textarea
                  id="invoice-body"
                  className={FORM_CONTROL}
                  value={invoiceBody}
                  onChange={e => setInvoiceBody(e.target.value)}
                  placeholder={t('email.defaultInvoiceBody', {
                    name: '{{name}}',
                    firstName: '{{firstName}}',
                    lastName: '{{lastName}}',
                    identifier: '{{identifier}}',
                    amount: '{{amount}}',
                  })}
                  rows={5}
                />
              </div>
            </div>
          )}

          {/* Quote template */}
          {activeTemplateTab === 'quote' && (
            <div className="email-template-block">
              <div className={FORM_GROUP}>
                <label htmlFor="quote-subject">
                  {t('email.subject')} ({t('emailConfig.quoteLabel')})
                </label>
                <input
                  type="text"
                  id="quote-subject"
                  className={FORM_CONTROL}
                  value={quoteSubject}
                  onChange={e => setQuoteSubject(e.target.value)}
                  placeholder={t('email.defaultQuoteSubject', { identifier: '{{identifier}}' })}
                />
              </div>
              <div className={FORM_GROUP}>
                <label htmlFor="quote-body">
                  {t('email.body')} ({t('emailConfig.quoteLabel')})
                </label>
                <textarea
                  id="quote-body"
                  className={FORM_CONTROL}
                  value={quoteBody}
                  onChange={e => setQuoteBody(e.target.value)}
                  placeholder={t('email.defaultQuoteBody', {
                    name: '{{name}}',
                    firstName: '{{firstName}}',
                    lastName: '{{lastName}}',
                    identifier: '{{identifier}}',
                    amount: '{{amount}}',
                  })}
                  rows={5}
                />
              </div>
            </div>
          )}

          <div className={cn(FORM_ACTIONS, 'mt-6')}>
            <Button
              type="button"
              variant="primary"
              onClick={handleSaveTemplates}
              disabled={isSavingTemplates}
            >
              {isSavingTemplates ? t('common.loading') : '💾 ' + t('common.save')}
            </Button>
          </div>
        </div>

        <aside className={EMAIL_CONFIG_VARIABLES_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('emailConfig.variablesReference')}</h3>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              fontSize: '0.9rem',
              marginBottom: '1rem',
            }}
          >
            {t('emailConfig.variablesReferenceDesc')}
          </p>
          <ul className="email-config-variables-list">
            <li>
              <code>{'{{name}}'}</code>
              <span>{t('emailConfig.varName')}</span>
            </li>
            <li>
              <code>{'{{firstName}}'}</code>
              <span>{t('emailConfig.varFirstName')}</span>
            </li>
            <li>
              <code>{'{{lastName}}'}</code>
              <span>{t('emailConfig.varLastName')}</span>
            </li>
            <li>
              <code>{'{{identifier}}'}</code>
              <span>{t('emailConfig.varIdentifier')}</span>
            </li>
            <li>
              <code>{'{{amount}}'}</code>
              <span>{t('emailConfig.varAmount')}</span>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
};

export default EmailConfigView;
