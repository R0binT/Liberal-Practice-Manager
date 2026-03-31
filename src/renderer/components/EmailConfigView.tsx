import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import type { EmailProvider, EmailTemplates } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

const EmailConfigView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();

  // Email connection state
  const [emailConnected, setEmailConnected] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [emailProvider, setEmailProvider] = useState<EmailProvider>('gmail');
  const [selectedProvider, setSelectedProvider] = useState<EmailProvider>('gmail');
  const [appPasswordEmail, setAppPasswordEmail] = useState('');
  const [appPasswordValue, setAppPasswordValue] = useState('');
  const [isConnectingEmail, setIsConnectingEmail] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(true);
  const [useGmailSignature, setUseGmailSignatureState] = useState(true);
  const [customSignature, setCustomSignatureState] = useState('');
  const [isSavingCustomSignature, setIsSavingCustomSignature] = useState(false);
  const [calendarSyncEnabled, setCalendarSyncEnabled] = useState(false);
  const [calendarDefaultId, setCalendarDefaultId] = useState('');
  const [calendarConfigured, setCalendarConfigured] = useState(false);
  const [isSavingCalendarConfig, setIsSavingCalendarConfig] = useState(false);
  const [isSyncingUpcoming, setIsSyncingUpcoming] = useState(false);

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
      const calendarStatus = await window.electronAPI.calendarSync.getStatus();
      if (config) {
        setEmailConnected(config.connected);
        setEmailAddress(config.email || '');
        const provider = (config.provider as EmailProvider) || 'gmail';
        setEmailProvider(provider);
        setSelectedProvider(provider);
        setOauthConfigured(config.oauthConfigured !== false);
        setUseGmailSignatureState(config.useGmailSignature !== false);
        setCustomSignatureState(config.customSignature ?? '');
      }
      setCalendarConfigured(calendarStatus.configured);
      setCalendarSyncEnabled(calendarStatus.enabled);
      setCalendarDefaultId(calendarStatus.defaultCalendarId ?? '');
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

  const handleConnectProvider = async () => {
    setIsConnectingEmail(true);
    try {
      const result = await window.electronAPI.email.connect({
        provider: selectedProvider,
        ...(selectedProvider === 'icloud' ||
        selectedProvider === 'yahoo' ||
        selectedProvider === 'aol'
          ? {
              email: appPasswordEmail.trim(),
              appPassword: appPasswordValue.trim(),
            }
          : {}),
      });
      if (result.success && result.email) {
        showSuccess(t('email.connectSuccess', { email: result.email }));
        setEmailConnected(true);
        setEmailAddress(result.email);
        setEmailProvider(selectedProvider);
      } else {
        showError(t('email.connectError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error connecting email provider:', error);
      showError(t('email.connectError', { error: String(error) }));
    } finally {
      setIsConnectingEmail(false);
    }
  };

  const handleDisconnectProvider = async () => {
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
      console.error('Error disconnecting provider:', error);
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

  const handleSaveCalendarSyncConfig = async () => {
    setIsSavingCalendarConfig(true);
    try {
      const status = await window.electronAPI.calendarSync.saveConfig({
        enabled: calendarSyncEnabled,
        defaultCalendarId: calendarDefaultId.trim() || undefined,
      });
      setCalendarSyncEnabled(status.enabled);
      setCalendarDefaultId(status.defaultCalendarId ?? '');
      showSuccess(t('emailConfig.calendarSyncSaved'));
    } catch (error) {
      console.error('Error saving calendar sync config:', error);
      showError(t('emailConfig.calendarSyncSaveError'));
    } finally {
      setIsSavingCalendarConfig(false);
    }
  };

  const handleSyncUpcomingAppointments = async () => {
    setIsSyncingUpcoming(true);
    try {
      const result = await window.electronAPI.calendarSync.syncUpcoming();
      if (result.success) {
        showSuccess(t('emailConfig.calendarSyncSuccess', { count: result.syncedCount ?? 0 }));
      } else {
        showError(t('emailConfig.calendarSyncError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error syncing upcoming appointments:', error);
      showError(t('emailConfig.calendarSyncError', { error: String(error) }));
    } finally {
      setIsSyncingUpcoming(false);
    }
  };

  const isProviderOAuth = selectedProvider === 'gmail' || selectedProvider === 'microsoft';
  const supportsCalendarSync =
    emailConnected && (emailProvider === 'gmail' || emailProvider === 'microsoft');
  const templateTabs: ReadonlyArray<'invoice' | 'quote'> = ['invoice', 'quote'];

  const handleTemplateTabsKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    const currentIndex = templateTabs.indexOf(activeTemplateTab);
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const nextTab = templateTabs[(currentIndex + 1) % templateTabs.length];
      setActiveTemplateTab(nextTab);
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const prevTab = templateTabs[(currentIndex - 1 + templateTabs.length) % templateTabs.length];
      setActiveTemplateTab(prevTab);
    }
  };

  return (
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <div>
          <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
            {t('emailConfig.title')}
          </Typography>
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
      </Box>

      {/* Email provider connection section */}
      <Box sx={{ ...layoutSx.formCard, ...pageLayoutSx.formPageBg }}>
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('email.configTitle')}
          </Typography>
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
                ✓ {t('email.configActive', { email: emailAddress, provider: emailProvider })}
              </div>
              {emailProvider === 'gmail' && (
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
              )}

              {!useGmailSignature && emailProvider === 'gmail' && (
                <Box sx={{ ...layoutSx.formGroup, mt: 2 }}>
                  <label htmlFor="email-custom-signature">
                    {t('emailConfig.customSignatureLabel')}
                  </label>
                  <Box
                    component="textarea"
                    id="email-custom-signature"
                    sx={layoutSx.formControl}
                    value={customSignature}
                    onChange={e => setCustomSignatureState(e.target.value)}
                    placeholder={t('emailConfig.customSignaturePlaceholder')}
                    rows={4}
                  />
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    size="small"
                    className="mt-2"
                    onClick={handleSaveCustomSignature}
                    disabled={isSavingCustomSignature}
                  >
                    {isSavingCustomSignature
                      ? t('common.loading')
                      : '💾 ' + t('emailConfig.saveCustomSignature')}
                  </Button>
                </Box>
              )}

              <Box sx={{ ...layoutSx.formActions, gap: 1.5 }}>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  onClick={handleTestEmail}
                  disabled={isTestingEmail}
                >
                  {isTestingEmail ? t('email.testing') : t('email.testConnection')}
                </Button>
                <Button
                  type="button"
                  variant="contained"
                  color="error"
                  onClick={handleDisconnectProvider}
                >
                  {t('email.disconnect')}
                </Button>
              </Box>
            </>
          ) : (
            <>
              {isProviderOAuth && !oauthConfigured && (
                <div
                  className="email-config-status email-config-status--warning"
                  style={{ marginBottom: '1rem' }}
                >
                  {t('email.oauthNotConfigured')}
                </div>
              )}
              <Box
                sx={{
                  ...layoutSx.formActions,
                  justifyContent: 'flex-start',
                  alignItems: 'flex-end',
                  gap: 2,
                }}
              >
                <Box sx={{ ...layoutSx.formGroup, mb: 0, minWidth: 260 }}>
                  <label htmlFor="email-provider">{t('email.selectProvider')}</label>
                  <Box
                    component="select"
                    id="email-provider"
                    sx={layoutSx.formControl}
                    value={selectedProvider}
                    onChange={e => setSelectedProvider(e.target.value as EmailProvider)}
                  >
                    <option value="gmail">Gmail</option>
                    <option value="microsoft">Microsoft (Outlook)</option>
                    <option value="icloud">iCloud</option>
                    <option value="yahoo">Yahoo</option>
                    <option value="aol">AOL</option>
                  </Box>
                </Box>
                {(selectedProvider === 'icloud' ||
                  selectedProvider === 'yahoo' ||
                  selectedProvider === 'aol') && (
                  <>
                    <Box sx={{ ...layoutSx.formGroup, mb: 2 }}>
                      <label htmlFor="provider-email">{t('email.providerEmail')}</label>
                      <Box
                        component="input"
                        type="email"
                        id="provider-email"
                        sx={layoutSx.formControl}
                        value={appPasswordEmail}
                        onChange={e => setAppPasswordEmail(e.target.value)}
                        placeholder={t('email.providerEmailPlaceholder')}
                      />
                    </Box>
                    <Box sx={{ ...layoutSx.formGroup, mb: 2 }}>
                      <label htmlFor="provider-app-password">
                        {t('email.providerAppPassword')}
                      </label>
                      <Box
                        component="input"
                        type="password"
                        id="provider-app-password"
                        sx={layoutSx.formControl}
                        value={appPasswordValue}
                        onChange={e => setAppPasswordValue(e.target.value)}
                        placeholder={t('email.providerAppPasswordPlaceholder')}
                      />
                    </Box>
                  </>
                )}
                <Button
                  type="button"
                  variant="contained"
                  color="primary"
                  onClick={handleConnectProvider}
                  disabled={isConnectingEmail}
                >
                  {isConnectingEmail ? t('email.connecting') : t('email.connectProvider')}
                </Button>
              </Box>
            </>
          )}

          <Box sx={{ ...layoutSx.formGroup, mt: 3 }}>
            <Typography component="h4" sx={{ fontSize: '1rem', mb: 1 }}>
              {t('emailConfig.calendarSyncTitle')}
            </Typography>
            <p
              style={{
                color: 'var(--color-text-secondary)',
                fontSize: '0.9rem',
                marginBottom: '0.75rem',
              }}
            >
              {t('emailConfig.calendarSyncDescription')}
            </p>
            {!emailConnected && (
              <div className="email-config-status email-config-status--warning">
                {t('emailConfig.calendarSyncConnectHint')}
              </div>
            )}
            {emailConnected && !supportsCalendarSync && (
              <div className="email-config-status email-config-status--warning">
                {t('emailConfig.calendarSyncUnsupportedProvider')}
              </div>
            )}
            {supportsCalendarSync && (
              <>
                {!calendarConfigured && (
                  <div className="email-config-status email-config-status--warning">
                    {t('emailConfig.calendarSyncReconnectHint')}
                  </div>
                )}
                <label className="email-signature-info-checkbox" style={{ marginTop: '0.75rem' }}>
                  <input
                    type="checkbox"
                    checked={calendarSyncEnabled}
                    onChange={e => setCalendarSyncEnabled(e.target.checked)}
                  />
                  <span>{t('emailConfig.calendarSyncEnabled')}</span>
                </label>
                <Box sx={{ ...layoutSx.formGroup, mt: 1 }}>
                  <label htmlFor="calendar-default-id">{t('emailConfig.calendarDefaultId')}</label>
                  <Box
                    component="input"
                    id="calendar-default-id"
                    sx={layoutSx.formControl}
                    value={calendarDefaultId}
                    onChange={e => setCalendarDefaultId(e.target.value)}
                    placeholder={t('emailConfig.calendarDefaultIdPlaceholder')}
                  />
                </Box>
                <Box sx={{ ...layoutSx.formActions, gap: 1.5, mt: 1.5 }}>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    onClick={handleSaveCalendarSyncConfig}
                    disabled={isSavingCalendarConfig}
                  >
                    {isSavingCalendarConfig
                      ? t('common.loading')
                      : t('emailConfig.saveCalendarSync')}
                  </Button>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    onClick={handleSyncUpcomingAppointments}
                    disabled={isSyncingUpcoming || !calendarConfigured}
                  >
                    {isSyncingUpcoming
                      ? t('common.loading')
                      : t('emailConfig.syncUpcomingAppointments')}
                  </Button>
                </Box>
              </>
            )}
          </Box>
        </Box>
      </Box>

      {/* Email templates + Variables side by side */}
      <Box
        sx={{
          ...layoutSx.formCard,
          ...pageLayoutSx.formPageBg,
          ...pageLayoutSx.emailConfigTemplatesLayout,
          mt: 4,
        }}
      >
        <Box sx={{ ...pageLayoutSx.formSectionPage, ...pageLayoutSx.emailConfigTemplatesSection }}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('emailConfig.templatesTitle')}
          </Typography>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              fontSize: '0.9rem',
              marginBottom: '1rem',
            }}
          >
            {t('emailConfig.templatesDescription')}
          </p>
          <div
            className="email-config-tabs"
            role="tablist"
            aria-label={t('emailConfig.templatesTitle')}
          >
            <button
              type="button"
              className={`email-config-tab ${activeTemplateTab === 'invoice' ? 'active' : ''}`}
              onClick={() => setActiveTemplateTab('invoice')}
              onKeyDown={handleTemplateTabsKeyDown}
              id="email-template-tab-invoice"
              role="tab"
              aria-selected={activeTemplateTab === 'invoice'}
              aria-controls="email-template-panel-invoice"
              tabIndex={activeTemplateTab === 'invoice' ? 0 : -1}
            >
              {t('emailConfig.invoiceTemplate')}
            </button>
            <button
              type="button"
              className={`email-config-tab ${activeTemplateTab === 'quote' ? 'active' : ''}`}
              onClick={() => setActiveTemplateTab('quote')}
              onKeyDown={handleTemplateTabsKeyDown}
              id="email-template-tab-quote"
              role="tab"
              aria-selected={activeTemplateTab === 'quote'}
              aria-controls="email-template-panel-quote"
              tabIndex={activeTemplateTab === 'quote' ? 0 : -1}
            >
              {t('emailConfig.quoteTemplate')}
            </button>
          </div>

          {/* Invoice template */}
          {activeTemplateTab === 'invoice' && (
            <div
              className="email-template-block"
              id="email-template-panel-invoice"
              role="tabpanel"
              aria-labelledby="email-template-tab-invoice"
            >
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="invoice-subject">
                  {t('email.subject')} ({t('emailConfig.invoiceLabel')})
                </label>
                <Box
                  component="input"
                  type="text"
                  id="invoice-subject"
                  sx={layoutSx.formControl}
                  value={invoiceSubject}
                  onChange={e => setInvoiceSubject(e.target.value)}
                  placeholder={t('email.defaultInvoiceSubject', { identifier: '{{identifier}}' })}
                />
              </Box>
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="invoice-body">
                  {t('email.body')} ({t('emailConfig.invoiceLabel')})
                </label>
                <Box
                  component="textarea"
                  id="invoice-body"
                  sx={layoutSx.formControl}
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
              </Box>
            </div>
          )}

          {/* Quote template */}
          {activeTemplateTab === 'quote' && (
            <div
              className="email-template-block"
              id="email-template-panel-quote"
              role="tabpanel"
              aria-labelledby="email-template-tab-quote"
            >
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="quote-subject">
                  {t('email.subject')} ({t('emailConfig.quoteLabel')})
                </label>
                <Box
                  component="input"
                  type="text"
                  id="quote-subject"
                  sx={layoutSx.formControl}
                  value={quoteSubject}
                  onChange={e => setQuoteSubject(e.target.value)}
                  placeholder={t('email.defaultQuoteSubject', { identifier: '{{identifier}}' })}
                />
              </Box>
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="quote-body">
                  {t('email.body')} ({t('emailConfig.quoteLabel')})
                </label>
                <Box
                  component="textarea"
                  id="quote-body"
                  sx={layoutSx.formControl}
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
              </Box>
            </div>
          )}

          <Box sx={{ ...layoutSx.formActions, mt: 3 }}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              onClick={handleSaveTemplates}
              disabled={isSavingTemplates}
            >
              {isSavingTemplates ? t('common.loading') : '💾 ' + t('common.save')}
            </Button>
          </Box>
        </Box>

        <Box component="aside" sx={pageLayoutSx.emailConfigVariablesSection}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('emailConfig.variablesReference')}
          </Typography>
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
        </Box>
      </Box>
    </Box>
  );
};

export default EmailConfigView;
