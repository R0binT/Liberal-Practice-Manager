import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { Button as UiButton } from '@/components/ui/button';
import {
  INVOICE_DETAIL_ACTIONS,
  INVOICE_DETAIL_CONTENT,
  INVOICE_DETAIL_INFO,
  INVOICE_DETAIL_SECTION,
  INVOICE_DETAIL_SECTION_TITLE,
  INVOICE_DETAIL_SESSIONS,
  INVOICE_DETAIL_TABLE,
  INVOICE_DETAIL_TD,
  INVOICE_DETAIL_TFOOT,
  INVOICE_DETAIL_TFOOT_TD,
  INVOICE_DETAIL_THEAD,
  INVOICE_DETAIL_TH,
  INVOICE_ACTIONS,
  INVOICE_AMOUNT,
  INVOICE_DATE,
  INVOICE_HEADER,
  INVOICE_INFO,
  INVOICE_INFO_H3,
  INVOICE_IDENTIFIER,
  INVOICE_ITEM,
  INVOICE_AMOUNT_STRONG,
  INVOICE_PERIOD,
  INVOICE_SESSIONS,
  LIST_CONTAINER,
  LIST_CONTAINER_PAGE_BG,
  MODAL_BACKDROP,
  MODAL_CLOSE_BUTTON,
  MODAL_CONTENT,
  MODAL_CONTENT_INVOICE_DETAIL,
  MODAL_HEADER,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { Quote } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';

import EmailComposeModal from './EmailComposeModal';
import { Button, ConfirmDialog, EmptyState } from './shared';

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
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <h2 className={VIEW_HEADER_TITLE}>{t('quotes.historyTitle')}</h2>
      </div>
      <div className={cn(LIST_CONTAINER, LIST_CONTAINER_PAGE_BG)}>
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
              <div
                key={quote.id}
                className={INVOICE_ITEM}
                onClick={() => quote.id && handleViewDetails(quote)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    quote.id && handleViewDetails(quote);
                  }
                }}
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
              >
                <div className={INVOICE_HEADER}>
                  <div className={INVOICE_INFO}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={INVOICE_INFO_H3}>{recipientName}</h3>
                    </div>
                    {quote.quoteIdentifier && (
                      <p className={cn(INVOICE_IDENTIFIER, 'uppercase')}>
                        {quote.quoteIdentifier.toUpperCase()}
                      </p>
                    )}
                    <p className={INVOICE_DATE}>{formattedDate}</p>
                    {quote.quoteValidityDays && (
                      <p className={INVOICE_PERIOD}>
                        {t('quotes.validity')}: {quote.quoteValidityDays} {t('quotes.days')}
                      </p>
                    )}
                  </div>
                  <div className={INVOICE_AMOUNT}>
                    <strong className={INVOICE_AMOUNT_STRONG}>
                      {quote.totalAmount.toFixed(2)} €
                    </strong>
                    <p className={INVOICE_SESSIONS}>
                      {quote.sessions.length} {t('invoices.appointments')}
                    </p>
                  </div>
                </div>
                <div className={INVOICE_ACTIONS} onClick={e => e.stopPropagation()}>
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={() => quote.id && handleViewDetails(quote)}
                  >
                    {t('invoices.viewDetails')}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {viewingQuote && (
        <div data-modal-backdrop className={MODAL_BACKDROP} onClick={() => setViewingQuote(null)}>
          <div
            className={cn(MODAL_CONTENT, MODAL_CONTENT_INVOICE_DETAIL)}
            onClick={e => e.stopPropagation()}
          >
            <div className={MODAL_HEADER}>
              <h2>{t('quotes.detailsTitle')}</h2>
              <UiButton
                type="button"
                variant="ghost"
                size="icon"
                className={MODAL_CLOSE_BUTTON}
                onClick={() => setViewingQuote(null)}
                aria-label={t('common.close')}
              >
                ×
              </UiButton>
            </div>

            <div className={INVOICE_DETAIL_CONTENT}>
              {/* Recipient */}
              <div className={INVOICE_DETAIL_SECTION}>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="m-0 text-[1.1rem] font-semibold text-foreground">
                    {t('billing.recipient')}
                  </h3>
                  {onViewPatient && viewingQuote.patientId && (
                    <Button
                      type="button"
                      variant="primary"
                      size="small"
                      onClick={() => {
                        onViewPatient(viewingQuote.patientId!);
                        setViewingQuote(null);
                      }}
                    >
                      {t('invoices.viewPatient')}
                    </Button>
                  )}
                </div>
                <div className={INVOICE_DETAIL_INFO}>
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
                </div>
              </div>

              {/* Quote Info */}
              <div className={INVOICE_DETAIL_SECTION}>
                <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('quotes.quoteInfo')}</h3>
                <div className={INVOICE_DETAIL_INFO}>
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
                </div>
              </div>

              {/* Sessions List */}
              <div className={INVOICE_DETAIL_SECTION}>
                <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('invoices.appointmentsList')}</h3>
                <div className={INVOICE_DETAIL_SESSIONS}>
                  <table className={INVOICE_DETAIL_TABLE}>
                    <thead className={INVOICE_DETAIL_THEAD}>
                      <tr>
                        <th className={INVOICE_DETAIL_TH}>{t('common.duration')}</th>
                        <th className={INVOICE_DETAIL_TH}>{t('common.price')}</th>
                        <th className={INVOICE_DETAIL_TH}>{t('quotes.quantity')}</th>
                        <th className={INVOICE_DETAIL_TH}>{t('invoices.total')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingQuote.sessions.map((session, index) => {
                        const quantity = (session as { quantity?: number }).quantity || 1;
                        const totalPrice = session.price * quantity;
                        const rowKey =
                          session.id ?? `session-${index}-${session.date}-${session.duration}`;
                        return (
                          <tr key={rowKey}>
                            <td className={INVOICE_DETAIL_TD}>
                              {session.duration} {t('invoices.min')}
                            </td>
                            <td className={INVOICE_DETAIL_TD}>{session.price.toFixed(2)} €</td>
                            <td className={INVOICE_DETAIL_TD}>{quantity}</td>
                            <td className={INVOICE_DETAIL_TD}>{totalPrice.toFixed(2)} €</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className={INVOICE_DETAIL_TFOOT}>
                      <tr>
                        <td className={INVOICE_DETAIL_TFOOT_TD}>
                          <strong>{t('invoices.total')}</strong>
                        </td>
                        <td className={INVOICE_DETAIL_TFOOT_TD}></td>
                        <td className={INVOICE_DETAIL_TFOOT_TD}></td>
                        <td className={INVOICE_DETAIL_TFOOT_TD}>
                          <strong>{viewingQuote.totalAmount.toFixed(2)} €</strong>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Total & Duration */}
              <div className={INVOICE_DETAIL_SECTION}>
                <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('invoices.total')}</h3>
                <div className={INVOICE_DETAIL_INFO}>
                  <p>
                    <strong>{t('invoices.totalAmount')}:</strong>{' '}
                    {viewingQuote.totalAmount.toFixed(2)} €
                  </p>
                  <p>
                    <strong>{t('invoices.totalDuration')}:</strong> {viewingQuote.totalDuration}{' '}
                    {t('invoices.min')}
                  </p>
                </div>
              </div>

              {viewingQuote.paymentConditions && (
                <div className={INVOICE_DETAIL_SECTION}>
                  <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('quotes.paymentConditions')}</h3>
                  <div className={INVOICE_DETAIL_INFO}>
                    <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                      {viewingQuote.paymentConditions}
                    </p>
                  </div>
                </div>
              )}

              {viewingQuote.savedPath && (
                <div className={INVOICE_DETAIL_SECTION}>
                  <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('invoices.file')}</h3>
                  <div className={INVOICE_DETAIL_INFO}>
                    <p>
                      <strong>{t('invoices.file')}:</strong> {viewingQuote.savedPath}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="small"
                      onClick={() => handleOpenFile(viewingQuote.savedPath!)}
                    >
                      {t('quotes.openFile')}
                    </Button>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className={INVOICE_DETAIL_ACTIONS}>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => viewingQuote.id && handleResave(viewingQuote.id)}
                >
                  {t('invoices.regenerate')}
                </Button>
                {viewingQuote.savedPath && (
                  <Button type="button" variant="secondary" onClick={handleOpenEmailModal}>
                    ✉️ {t('email.sendByEmail')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => viewingQuote.id && handleDelete(viewingQuote.id)}
                >
                  {t('common.delete')}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setViewingQuote(null)}>
                  {t('common.close')}
                </Button>
              </div>
            </div>
          </div>
        </div>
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
    </div>
  );
};

export default QuotesHistoryView;
