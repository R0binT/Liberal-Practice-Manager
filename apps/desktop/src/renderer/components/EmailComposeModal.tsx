import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { getEmailConfig, sendEmail } from '@/application-client/email-client';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import { useNotificationContext } from '../contexts/NotificationContext';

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
  /** Patient display name used for transactional personalization */
  patientDisplayName?: string;
  /** Document kind used for deliverability-friendly context */
  documentType?: 'invoice' | 'quote';
  /** Invoice/quote identifier shown in the email */
  documentIdentifier?: string;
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
  patientDisplayName,
  documentType,
  documentIdentifier,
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
      const config = await getEmailConfig();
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
      const result = await sendEmail({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        attachmentPath,
        attachmentName,
        patientId: !defaultTo && patientId ? patientId : undefined,
        patientDisplayName,
        documentType,
        documentIdentifier,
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
    <Box data-modal-backdrop sx={layoutSx.modalBackdrop} onClick={onClose}>
      <Box
        sx={[layoutSx.modalContentPaper, pageLayoutSx.modalContentEmailMaxWidth]}
        onClick={e => e.stopPropagation()}
      >
        <Box sx={layoutSx.modalHeader}>
          <Typography
            component="h2"
            sx={{ m: 0, fontSize: 'var(--font-size-2xl)', fontWeight: 600 }}
          >
            {t('email.composeTitle')}
          </Typography>
          <Button
            type="button"
            variant="text"
            color="inherit"
            sx={layoutSx.modalCloseButton}
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </Button>
        </Box>

        {isConfigured === false ? (
          <Box sx={pageLayoutSx.emailComposeBody}>
            <Box sx={pageLayoutSx.emailNotConfigured}>
              <Typography component="p" sx={{ mb: 1, fontSize: '1.05rem', fontWeight: 600 }}>
                {t('email.notConfigured')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.emailNotConfiguredHint}>
                {t('email.notConfiguredHint')}
              </Typography>
            </Box>
            <Box sx={pageLayoutSx.emailComposeActions}>
              <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
                {t('common.close')}
              </Button>
            </Box>
          </Box>
        ) : (
          <Box sx={pageLayoutSx.emailComposeBody}>
            <Box sx={[layoutSx.formGroup, { mb: 0 }]}>
              <label htmlFor="email-to">{t('email.to')}</label>
              <Box
                component="input"
                type="email"
                id="email-to"
                sx={layoutSx.formControl}
                value={to}
                onChange={e => setTo(e.target.value)}
                placeholder={t('email.toPlaceholder')}
                disabled={isSending}
              />
            </Box>

            <Box sx={[layoutSx.formGroup, { mb: 0 }]}>
              <label htmlFor="email-subject">{t('email.subject')}</label>
              <Box
                component="input"
                type="text"
                id="email-subject"
                sx={layoutSx.formControl}
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder={t('email.subjectPlaceholder')}
                disabled={isSending}
              />
            </Box>

            <Box sx={[layoutSx.formGroup, { mb: 0 }]}>
              <label htmlFor="email-body">{t('email.body')}</label>
              <Box
                component="textarea"
                id="email-body"
                sx={[layoutSx.formControlMultiline, { minHeight: 120 }]}
                value={body}
                onChange={e => setBody(e.target.value)}
                placeholder={t('email.bodyPlaceholder')}
                rows={8}
                disabled={isSending}
              />
            </Box>

            {attachmentPath && (
              <Box sx={pageLayoutSx.emailAttachmentInfo}>
                <Box component="span" sx={pageLayoutSx.emailAttachmentIcon}>
                  📎
                </Box>
                <Box component="span" sx={pageLayoutSx.emailAttachmentName}>
                  {attachmentName || attachmentPath.split(/[\\/]/).pop()}
                </Box>
              </Box>
            )}

            <Box sx={pageLayoutSx.emailComposeActions}>
              <Button
                type="button"
                variant="contained"
                color="primary"
                onClick={handleSend}
                disabled={isSending}
              >
                {isSending ? t('email.sending') : t('email.send')}
              </Button>
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                onClick={onClose}
                disabled={isSending}
              >
                {t('common.cancel')}
              </Button>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default EmailComposeModal;
