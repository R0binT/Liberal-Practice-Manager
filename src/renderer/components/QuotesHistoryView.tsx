import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { Quote } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';

import EmailComposeModal from './EmailComposeModal';
import { ConfirmDialog, EmptyState } from './shared';

interface QuotesHistoryViewProps {
  onViewPatient?: (patientId: number) => void;
}

const QuotesHistoryView: React.FC<QuotesHistoryViewProps> = ({ onViewPatient }) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [viewingQuote, setViewingQuote] = useState<Quote | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; quoteId: number } | null>(
    null
  );
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailModalDefaults, setEmailModalDefaults] = useState<{
    to: string;
    subject: string;
    body: string;
    attachmentPath?: string;
    attachmentName?: string;
    patientId?: number;
  }>({ to: '', subject: '', body: '' });

  const handleOpenEmailModal = async () => {
    if (!viewingQuote) return;
    const fullName = viewingQuote.patientName || viewingQuote.manualRecipient?.name || '';
    const { firstName, lastName } = splitFullName(fullName);
    const vars = {
      name: fullName,
      firstName,
      lastName,
      identifier: viewingQuote.quoteIdentifier || '',
      amount: viewingQuote.totalAmount.toFixed(2),
    };
    const resolved = await getResolvedEmailTemplate('quote', vars);
    let patientEmail = '';
    if (viewingQuote.patientId) {
      try {
        const patient = await window.electronAPI.patients.getById(viewingQuote.patientId);
        patientEmail = patient?.email ?? '';
      } catch {
        // ignore
      }
    }
    setEmailModalDefaults({
      to: patientEmail,
      subject:
        resolved?.subject ??
        (viewingQuote.quoteIdentifier
          ? `${t('quotes.title')} ${viewingQuote.quoteIdentifier.toUpperCase()}`
          : `${t('quotes.title')} - ${viewingQuote.patientName || ''}`),
      body: resolved?.body ?? t('email.defaultQuoteBody', vars),
      attachmentPath: viewingQuote.savedPath,
      attachmentName: viewingQuote.quoteIdentifier
        ? `${viewingQuote.quoteIdentifier}.pdf`
        : `devis-${viewingQuote.patientName || 'document'}.pdf`,
      patientId: viewingQuote.patientId ?? undefined,
    });
    setShowEmailModal(true);
  };

  const loadQuoteHistory = async () => {
    try {
      const loadedQuotes = await window.electronAPI.quotes.getAll();
      setQuotes(loadedQuotes);
    } catch (error) {
      console.error('Error loading quote history:', error);
      showError(t('quotes.loadError'));
    }
  };

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: load data on mount */
    loadQuoteHistory();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const handleResave = async (quoteId: number) => {
    try {
      const quote = await window.electronAPI.quotes.getById(quoteId);
      if (!quote) {
        showError(t('quotes.notFound'));
        return;
      }

      const result = await window.electronAPI.quotes.regenerate(quoteId);
      if (result.success && result.path) {
        const quoteData = {
          patientId: quote.patientId,
          patientName: quote.patientName,
          manualRecipient: quote.manualRecipient,
          sessions: quote.sessions,
          totalAmount: quote.totalAmount,
          totalDuration: quote.totalDuration,
          quoteValidityDays: quote.quoteValidityDays,
          paymentConditions: quote.paymentConditions,
        };

        const saveResult = await window.electronAPI.pdf.save(
          result.path,
          undefined,
          undefined,
          quoteData,
          quoteId
        );
        if (saveResult.success && !saveResult.cancelled) {
          showSuccess(t('quotes.resaveSuccess'));
          loadQuoteHistory();
        } else if (saveResult.cancelled) {
          // User cancelled, that's fine
        } else {
          showError(`${t('common.error')}: ${saveResult.error || t('quotes.resaveError')}`);
        }
      } else {
        showError(`${t('common.error')}: ${result.error || t('quotes.regenerateError')}`);
      }
    } catch (error) {
      console.error('Error resaving quote:', error);
      showError(t('quotes.resaveError2'));
    }
  };

  const handleDelete = (quoteId: number) => {
    setConfirmDelete({ isOpen: true, quoteId });
  };

  const confirmDeleteQuote = async () => {
    if (!confirmDelete) return;
    try {
      const success = await window.electronAPI.quotes.delete(confirmDelete.quoteId);
      if (success) {
        showSuccess(t('quotes.deleteSuccess'));
        loadQuoteHistory();
        setViewingQuote(null);
      } else {
        showError(t('quotes.deleteError'));
      }
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting quote:', error);
      showError(t('quotes.deleteError2'));
      setConfirmDelete(null);
    }
  };

  const handleViewDetails = (quote: Quote) => {
    setViewingQuote(quote);
  };

  const handleOpenFile = (filePath: string) => {
    window.electronAPI.shell.showItemInFolder(filePath);
  };

  return (
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {t('quotes.historyTitle')}
        </Typography>
      </Box>
      <Box sx={[layoutSx.listContainer, layoutSx.listContainerPageBg]}>
        {quotes.length === 0 ? (
          <EmptyState description={t('quotes.noQuotes')} />
        ) : (
          quotes.map(quote => {
            const date = new Date(quote.createdAt);
            const formattedDate = date.toLocaleDateString('fr-FR', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            const recipientName = quote.patientName || quote.manualRecipient?.name || '';

            return (
              <Box
                key={quote.id}
                sx={[pageLayoutSx.invoiceItem, { cursor: 'pointer' }]}
                onClick={() => quote.id && handleViewDetails(quote)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    quote.id && handleViewDetails(quote);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <Box sx={pageLayoutSx.invoiceHeader}>
                  <Box sx={pageLayoutSx.invoiceInfo}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                      <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                        {recipientName}
                      </Typography>
                    </Box>
                    {quote.quoteIdentifier && (
                      <Typography
                        component="p"
                        sx={[pageLayoutSx.invoiceIdentifier, { textTransform: 'uppercase' }]}
                      >
                        {quote.quoteIdentifier.toUpperCase()}
                      </Typography>
                    )}
                    <Typography component="p" sx={pageLayoutSx.invoiceDate}>
                      {formattedDate}
                    </Typography>
                    {quote.quoteValidityDays && (
                      <Typography component="p" sx={pageLayoutSx.invoicePeriod}>
                        {t('quotes.validity')}: {quote.quoteValidityDays} {t('quotes.days')}
                      </Typography>
                    )}
                  </Box>
                  <Box sx={pageLayoutSx.invoiceAmount}>
                    <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                      {quote.totalAmount.toFixed(2)} €
                    </Typography>
                    <Typography component="p" sx={pageLayoutSx.invoiceSessions}>
                      {quote.sessions.length} {t('invoices.appointments')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={pageLayoutSx.invoiceActions} onClick={e => e.stopPropagation()}>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    size="small"
                    onClick={() => quote.id && handleViewDetails(quote)}
                  >
                    {t('invoices.viewDetails')}
                  </Button>
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {viewingQuote && (
        <Box data-modal-backdrop sx={layoutSx.modalBackdrop} onClick={() => setViewingQuote(null)}>
          <Box
            sx={[layoutSx.modalContentPaper, pageLayoutSx.modalContentInvoiceDetailMaxWidth]}
            onClick={e => e.stopPropagation()}
          >
            <Box sx={layoutSx.modalHeader}>
              <Typography
                component="h2"
                sx={{ m: 0, fontSize: 'var(--font-size-2xl)', fontWeight: 600 }}
              >
                {t('quotes.detailsTitle')}
              </Typography>
              <Button
                type="button"
                variant="text"
                color="inherit"
                sx={layoutSx.modalCloseButton}
                onClick={() => setViewingQuote(null)}
                aria-label={t('common.close')}
              >
                ×
              </Button>
            </Box>

            <Box sx={pageLayoutSx.invoiceDetailContent}>
              {/* Recipient */}
              <Box sx={pageLayoutSx.invoiceDetailSection}>
                <Box
                  sx={{
                    mb: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Typography component="h3" sx={{ m: 0, fontSize: '1.1rem', fontWeight: 600 }}>
                    {t('billing.recipient')}
                  </Typography>
                  {onViewPatient && viewingQuote.patientId && (
                    <Button
                      type="button"
                      variant="contained"
                      color="primary"
                      size="small"
                      onClick={() => {
                        onViewPatient(viewingQuote.patientId!);
                        setViewingQuote(null);
                      }}
                    >
                      {t('invoices.viewPatient')}
                    </Button>
                  )}
                </Box>
                <Box sx={pageLayoutSx.invoiceDetailInfo}>
                  {viewingQuote.patientName ? (
                    <p style={{ margin: 0 }}>
                      <strong>{t('invoices.name')}:</strong> {viewingQuote.patientName}
                    </p>
                  ) : viewingQuote.manualRecipient?.name ? (
                    <>
                      <p style={{ margin: 0 }}>
                        <strong>{t('invoices.name')}:</strong> {viewingQuote.manualRecipient.name}
                      </p>
                      {viewingQuote.manualRecipient.address && (
                        <p style={{ margin: 0 }}>{viewingQuote.manualRecipient.address}</p>
                      )}
                      {viewingQuote.manualRecipient.postalCode &&
                        viewingQuote.manualRecipient.city && (
                          <p style={{ margin: 0 }}>
                            {viewingQuote.manualRecipient.postalCode}{' '}
                            {viewingQuote.manualRecipient.city}
                          </p>
                        )}
                    </>
                  ) : (
                    <p style={{ margin: 0 }}>
                      <strong>{t('invoices.name')}:</strong> -
                    </p>
                  )}
                </Box>
              </Box>

              {/* Quote Info */}
              <Box sx={pageLayoutSx.invoiceDetailSection}>
                <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                  {t('quotes.quoteInfo')}
                </Typography>
                <Box sx={pageLayoutSx.invoiceDetailInfo}>
                  {viewingQuote.quoteIdentifier && (
                    <p style={{ margin: 0 }}>
                      <strong>{t('quotes.identifier')}:</strong>{' '}
                      {viewingQuote.quoteIdentifier.toUpperCase()}
                    </p>
                  )}
                  <p>
                    <strong>{t('invoices.creationDate')}:</strong>{' '}
                    {new Date(viewingQuote.createdAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  {viewingQuote.quoteValidityDays && (
                    <p>
                      <strong>{t('quotes.validity')}:</strong> {viewingQuote.quoteValidityDays}{' '}
                      {t('quotes.days')}
                    </p>
                  )}
                </Box>
              </Box>

              {/* Sessions List */}
              <Box sx={pageLayoutSx.invoiceDetailSection}>
                <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                  {t('invoices.appointmentsList')}
                </Typography>
                <Box sx={pageLayoutSx.invoiceDetailSessions}>
                  <Box component="table" sx={pageLayoutSx.invoiceDetailTable}>
                    <Box component="thead" sx={pageLayoutSx.invoiceDetailThead}>
                      <Box component="tr">
                        <Box component="th" sx={pageLayoutSx.invoiceDetailTh}>
                          {t('common.duration')}
                        </Box>
                        <Box component="th" sx={pageLayoutSx.invoiceDetailTh}>
                          {t('common.price')}
                        </Box>
                        <Box component="th" sx={pageLayoutSx.invoiceDetailTh}>
                          {t('quotes.quantity')}
                        </Box>
                        <Box component="th" sx={pageLayoutSx.invoiceDetailTh}>
                          {t('invoices.total')}
                        </Box>
                      </Box>
                    </Box>
                    <Box component="tbody">
                      {viewingQuote.sessions.map((session, index) => {
                        const quantity = (session as { quantity?: number }).quantity || 1;
                        const totalPrice = session.price * quantity;
                        const rowKey =
                          session.id ?? `session-${index}-${session.date}-${session.duration}`;
                        return (
                          <Box component="tr" key={rowKey}>
                            <Box component="td" sx={pageLayoutSx.invoiceDetailTd}>
                              {session.duration} {t('invoices.min')}
                            </Box>
                            <Box component="td" sx={pageLayoutSx.invoiceDetailTd}>
                              {session.price.toFixed(2)} €
                            </Box>
                            <Box component="td" sx={pageLayoutSx.invoiceDetailTd}>
                              {quantity}
                            </Box>
                            <Box component="td" sx={pageLayoutSx.invoiceDetailTd}>
                              {totalPrice.toFixed(2)} €
                            </Box>
                          </Box>
                        );
                      })}
                    </Box>
                    <Box component="tfoot" sx={pageLayoutSx.invoiceDetailTfoot}>
                      <Box component="tr">
                        <Box component="td" sx={pageLayoutSx.invoiceDetailTfootTd}>
                          <strong>{t('invoices.total')}</strong>
                        </Box>
                        <Box component="td" sx={pageLayoutSx.invoiceDetailTfootTd} />
                        <Box component="td" sx={pageLayoutSx.invoiceDetailTfootTd} />
                        <Box component="td" sx={pageLayoutSx.invoiceDetailTfootTd}>
                          <strong>{viewingQuote.totalAmount.toFixed(2)} €</strong>
                        </Box>
                      </Box>
                    </Box>
                  </Box>
                </Box>
              </Box>

              {/* Total & Duration */}
              <Box sx={pageLayoutSx.invoiceDetailSection}>
                <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                  {t('invoices.total')}
                </Typography>
                <Box sx={pageLayoutSx.invoiceDetailInfo}>
                  <p>
                    <strong>{t('invoices.totalAmount')}:</strong>{' '}
                    {viewingQuote.totalAmount.toFixed(2)} €
                  </p>
                  <p>
                    <strong>{t('invoices.totalDuration')}:</strong> {viewingQuote.totalDuration}{' '}
                    {t('invoices.min')}
                  </p>
                </Box>
              </Box>

              {viewingQuote.paymentConditions && (
                <Box sx={pageLayoutSx.invoiceDetailSection}>
                  <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                    {t('quotes.paymentConditions')}
                  </Typography>
                  <Box sx={pageLayoutSx.invoiceDetailInfo}>
                    <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                      {viewingQuote.paymentConditions}
                    </p>
                  </Box>
                </Box>
              )}

              {viewingQuote.savedPath && (
                <Box sx={pageLayoutSx.invoiceDetailSection}>
                  <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                    {t('invoices.file')}
                  </Typography>
                  <Box sx={pageLayoutSx.invoiceDetailInfo}>
                    <p>
                      <strong>{t('invoices.file')}:</strong> {viewingQuote.savedPath}
                    </p>
                    <Button
                      type="button"
                      variant="outlined"
                      color="secondary"
                      size="small"
                      onClick={() => handleOpenFile(viewingQuote.savedPath!)}
                    >
                      {t('quotes.openFile')}
                    </Button>
                  </Box>
                </Box>
              )}

              {/* Actions */}
              <Box sx={pageLayoutSx.invoiceDetailActions}>
                <Button
                  type="button"
                  variant="contained"
                  color="primary"
                  onClick={() => viewingQuote.id && handleResave(viewingQuote.id)}
                >
                  {t('invoices.regenerate')}
                </Button>
                {viewingQuote.savedPath && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    onClick={handleOpenEmailModal}
                  >
                    ✉️ {t('email.sendByEmail')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="contained"
                  color="error"
                  onClick={() => viewingQuote.id && handleDelete(viewingQuote.id)}
                >
                  {t('common.delete')}
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  onClick={() => setViewingQuote(null)}
                >
                  {t('common.close')}
                </Button>
              </Box>
            </Box>
          </Box>
        </Box>
      )}

      <ConfirmDialog
        isOpen={confirmDelete?.isOpen || false}
        title={t('quotes.deleteTitle')}
        message={t('quotes.deleteMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={confirmDeleteQuote}
        onCancel={() => setConfirmDelete(null)}
      />
      {viewingQuote && (
        <EmailComposeModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          defaultTo={emailModalDefaults.to}
          defaultSubject={emailModalDefaults.subject}
          defaultBody={emailModalDefaults.body}
          attachmentPath={emailModalDefaults.attachmentPath}
          attachmentName={emailModalDefaults.attachmentName}
          patientId={emailModalDefaults.patientId}
        />
      )}
    </Box>
  );
};

export default QuotesHistoryView;
