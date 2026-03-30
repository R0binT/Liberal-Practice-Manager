import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { Button as UiButton } from '@/components/ui/button';

import { useNotificationContext } from '../contexts/NotificationContext';

import { Button } from './shared';

interface EmailComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Pre-filled recipient email (from patient record) */
  defaultTo?: string;
  /** Pre-filled subject line */
  defaultSubject?: string;
  /** Pre-filled email body */
  defaultBody?: string;
  /** Path to the PDF file to attach */
  attachmentPath?: string;
  /** Display name for the attachment */
  attachmentName?: string;
  /** When patient had no email, save the address we send to in the patient record */
  patientId?: number;
}

const EmailComposeModal: React.FC<EmailComposeModalProps> = ({
  isOpen,
  onClose,
  defaultTo = '',
  defaultSubject = '',
  defaultBody = '',
  attachmentPath,
  attachmentName,
  patientId,
}) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [to, setTo] = useState(defaultTo);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [isSending, setIsSending] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTo(defaultTo);
      setSubject(defaultSubject);
      setBody(defaultBody);
      checkEmailConfig();
    }
  }, [isOpen, defaultTo, defaultSubject, defaultBody]);

  const checkEmailConfig = async () => {
    try {
      const config = await window.electronAPI.email.getConfig();
      setIsConfigured(config?.connected ?? false);
    } catch {
      setIsConfigured(false);
    }
  };

  const handleSend = async () => {
    if (!to.trim()) {
      showError(t('email.recipientRequired'));
      return;
    }
    if (!subject.trim()) {
      showError(t('email.subjectRequired'));
      return;
    }

    setIsSending(true);
    try {
      const result = await window.electronAPI.email.send({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        attachmentPath,
        attachmentName,
        patientId: !defaultTo && patientId ? patientId : undefined,
      });

      if (result.success) {
        showSuccess(t('email.sendSuccess'));
        onClose();
      } else {
        showError(t('email.sendError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error sending email:', error);
      showError(t('email.sendError', { error: String(error) }));
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay fixed inset-0 z-[var(--z-modal-backdrop)] flex items-center justify-center bg-[var(--modal-backdrop-bg)] p-[var(--spacing-xl)] backdrop-blur-[var(--modal-backdrop-blur)]"
      onClick={onClose}
    >
      <div className="modal-content email-compose-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('email.composeTitle')}</h2>
          <UiButton
            type="button"
            variant="ghost"
            size="icon"
            className="modal-close"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </UiButton>
        </div>

        {isConfigured === false ? (
          <div className="email-compose-body">
            <div className="email-not-configured">
              <p>{t('email.notConfigured')}</p>
              <p className="email-not-configured-hint">{t('email.notConfiguredHint')}</p>
            </div>
            <div className="email-compose-actions">
              <Button type="button" variant="secondary" onClick={onClose}>
                {t('common.close')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="email-compose-body">
            <div className="form-group">
              <label htmlFor="email-to">{t('email.to')}</label>
              <input
                type="email"
                id="email-to"
                value={to}
                onChange={e => setTo(e.target.value)}
                placeholder={t('email.toPlaceholder')}
                disabled={isSending}
              />
            </div>

            <div className="form-group">
              <label htmlFor="email-subject">{t('email.subject')}</label>
              <input
                type="text"
                id="email-subject"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder={t('email.subjectPlaceholder')}
                disabled={isSending}
              />
            </div>

            <div className="form-group">
              <label htmlFor="email-body">{t('email.body')}</label>
              <textarea
                id="email-body"
                value={body}
                onChange={e => setBody(e.target.value)}
                placeholder={t('email.bodyPlaceholder')}
                rows={8}
                disabled={isSending}
              />
            </div>

            {attachmentPath && (
              <div className="email-attachment-info">
                <span className="email-attachment-icon">📎</span>
                <span className="email-attachment-name">
                  {attachmentName || attachmentPath.split(/[\\/]/).pop()}
                </span>
              </div>
            )}

            <div className="email-compose-actions">
              <Button type="button" variant="primary" onClick={handleSend} disabled={isSending}>
                {isSending ? t('email.sending') : t('email.send')}
              </Button>
              <Button type="button" variant="secondary" onClick={onClose} disabled={isSending}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailComposeModal;
