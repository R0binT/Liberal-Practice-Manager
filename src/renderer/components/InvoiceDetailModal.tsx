import React, { useState } from 'react';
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
  INVOICE_DETAIL_TBODY_ROW,
  INVOICE_DETAIL_TD,
  INVOICE_DETAIL_TFOOT,
  INVOICE_DETAIL_TFOOT_TD,
  INVOICE_DETAIL_THEAD,
  INVOICE_DETAIL_TH,
  MODAL_BACKDROP,
  MODAL_CLOSE_BUTTON,
  MODAL_CONTENT,
  MODAL_CONTENT_INVOICE_DETAIL,
  MODAL_HEADER,
  PAYMENT_METHOD_BADGE,
  PAYMENT_STATUS_BADGE,
  PAYMENT_STATUS_BADGE_PAID,
  PAYMENT_STATUS_BADGE_UNPAID,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { BillingSession, Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';

import EditAppointmentModal from './EditAppointmentModal';
import EmailComposeModal from './EmailComposeModal';
import { Button, ConfirmDialog } from './shared';

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  onResave: (invoiceId: number) => void;
  onDelete: (invoiceId: number) => void;
  onViewPatient?: (patientId: number) => void;
}

const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onResave,
  onDelete,
  onViewPatient,
}) => {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [viewingAppointment, setViewingAppointment] = useState<
    | (BillingSession & {
        patient?: { id?: number; firstName: string; lastName: string };
      })
    | null
  >(null);
  const [emailModalDefaults, setEmailModalDefaults] = useState<{
    to: string;
    subject: string;
    body: string;
    attachmentPath?: string;
    attachmentName?: string;
    patientId?: number;
  }>({ to: '', subject: '', body: '' });

  const handleOpenEmailModal = async () => {
    if (!invoice) return;
    const fullName = invoice.patientName || invoice.manualRecipient?.name || '';
    const { firstName, lastName } = splitFullName(fullName);
    const vars = {
      name: fullName,
      firstName,
      lastName,
      identifier: invoice.invoiceIdentifier || '',
      amount: invoice.totalAmount.toFixed(2),
    };
    let patientEmail = '';
    if (invoice.patientId) {
      try {
        const patient = await window.electronAPI.patients.getById(invoice.patientId);
        patientEmail = patient?.email ?? '';
      } catch {
        // ignore
      }
    }
    const resolved = await getResolvedEmailTemplate('invoice', vars);
    setEmailModalDefaults({
      to: patientEmail,
      subject:
        resolved?.subject ??
        (invoice.invoiceIdentifier
          ? `${t('invoices.invoice')} ${invoice.invoiceIdentifier}`
          : `${t('invoices.invoice')} - ${invoice.patientName || ''}`),
      body: resolved?.body ?? t('email.defaultInvoiceBody', vars),
      attachmentPath: invoice.savedPath,
      attachmentName: invoice.invoiceIdentifier
        ? `${invoice.invoiceIdentifier}.pdf`
        : `facture-${invoice.patientName || 'document'}.pdf`,
      patientId: invoice.patientId ?? undefined,
    });
    setShowEmailModal(true);
  };

  if (!isOpen || !invoice) {
    return null;
  }

  const date = new Date(invoice.createdAt);
  const formattedDate = date.toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const periodText =
    invoice.periodStart && invoice.periodEnd
      ? `${new Date(invoice.periodStart).toLocaleDateString('fr-FR')} - ${new Date(invoice.periodEnd).toLocaleDateString('fr-FR')}`
      : invoice.periodStart
        ? `${t('common.from')} ${new Date(invoice.periodStart).toLocaleDateString('fr-FR')}`
        : '';

  const isPaid = invoice.paymentStatus === PaymentStatus.PAID;
  const paymentMethodLabels: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
    [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
    [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
    [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
    [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
  };

  const sortedSessions = [...invoice.sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const handleSessionClick = async (session: (typeof invoice.sessions)[0]) => {
    if (!session.id) return;
    try {
      const fullSession = await window.electronAPI.billing.getById(session.id);
      if (fullSession) setViewingAppointment(fullSession);
    } catch {
      // Session may have been deleted, ignore
    }
  };

  return (
    <div data-modal-backdrop className={MODAL_BACKDROP} onClick={onClose}>
      <div
        className={cn(MODAL_CONTENT, MODAL_CONTENT_INVOICE_DETAIL)}
        onClick={e => e.stopPropagation()}
      >
        <div className={MODAL_HEADER}>
          <div className="flex flex-wrap items-center gap-4">
            <h2>{t('invoices.detailsTitle')}</h2>
            <span
              className={cn(
                PAYMENT_STATUS_BADGE,
                isPaid ? PAYMENT_STATUS_BADGE_PAID : PAYMENT_STATUS_BADGE_UNPAID
              )}
            >
              {isPaid ? t('invoices.paid') : t('invoices.pending')}
            </span>
            {isPaid && invoice.paymentMethod && (
              <span className={PAYMENT_METHOD_BADGE}>
                {paymentMethodLabels[invoice.paymentMethod]}
              </span>
            )}
          </div>
          <UiButton
            type="button"
            variant="ghost"
            size="icon"
            className={MODAL_CLOSE_BUTTON}
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </UiButton>
        </div>

        <div className={INVOICE_DETAIL_CONTENT}>
          {/* Patient Info */}
          <div className={INVOICE_DETAIL_SECTION}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="m-0 text-[1.1rem] font-semibold text-foreground">
                {t('invoices.patient')}
              </h3>
              {onViewPatient && invoice.patientId && (
                <Button
                  type="button"
                  variant="primary"
                  size="small"
                  onClick={() => {
                    onViewPatient(invoice.patientId!);
                    onClose();
                  }}
                >
                  {t('invoices.viewPatient')}
                </Button>
              )}
            </div>
            <div className={INVOICE_DETAIL_INFO}>
              {invoice.patientName ? (
                <p style={{ margin: 0 }}>
                  <strong>{t('invoices.name')}:</strong> {invoice.patientName}
                </p>
              ) : invoice.manualRecipient?.name ? (
                <>
                  <p style={{ margin: 0 }}>
                    <strong>{t('invoices.name')}:</strong> {invoice.manualRecipient.name}
                  </p>
                  {invoice.manualRecipient.address && (
                    <p style={{ margin: 0 }}>{invoice.manualRecipient.address}</p>
                  )}
                  {invoice.manualRecipient.postalCode && invoice.manualRecipient.city && (
                    <p style={{ margin: 0 }}>
                      {invoice.manualRecipient.postalCode} {invoice.manualRecipient.city}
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

          {/* Invoice Info */}
          <div className={INVOICE_DETAIL_SECTION}>
            {invoice.invoiceIdentifier && (
              <div className={cn(INVOICE_DETAIL_INFO, 'mb-4')}>
                <p style={{ margin: 0 }}>
                  <strong>{t('invoices.invoiceIdentifier')}:</strong> {invoice.invoiceIdentifier}
                </p>
              </div>
            )}
            <h3 className={INVOICE_DETAIL_SECTION_TITLE}>{t('invoices.invoiceInfo')}</h3>
            <div className={INVOICE_DETAIL_INFO}>
              {invoice.invoiceIdentifier && (
                <p>
                  <strong>{t('invoices.invoiceIdentifier')}:</strong> {invoice.invoiceIdentifier}
                </p>
              )}
              <p>
                <strong>{t('invoices.creationDate')}:</strong> {formattedDate}
              </p>
              {periodText && (
                <p>
                  <strong>{t('invoices.period')}:</strong> {periodText}
                </p>
              )}
              <p>
                <strong>{t('invoices.appointmentCount')}:</strong> {invoice.sessions.length}
              </p>
              <p>
                <strong>{t('invoices.totalDuration')}:</strong> {invoice.totalDuration}{' '}
                {t('invoices.minutes')}
              </p>
              <p>
                <strong>{t('invoices.totalAmount')}:</strong> {invoice.totalAmount.toFixed(2)} €
              </p>
              {isPaid && invoice.paidAt && (
                <p>
                  <strong>{t('invoices.paymentDate')}:</strong>{' '}
                  {new Date(invoice.paidAt).toLocaleDateString('fr-FR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </p>
              )}
              {invoice.savedPath && (
                <>
                  <p>
                    <strong>{t('invoices.file')}:</strong> {invoice.savedPath}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={() => window.electronAPI.shell.showItemInFolder(invoice.savedPath!)}
                  >
                    {t('invoices.openFile')}
                  </Button>
                </>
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
                    <th className={INVOICE_DETAIL_TH}>{t('invoices.date')}</th>
                    <th className={INVOICE_DETAIL_TH}>{t('invoices.duration')}</th>
                    <th className={INVOICE_DETAIL_TH}>{t('invoices.price')}</th>
                    {sortedSessions.some(s => s.notes) && (
                      <th className={INVOICE_DETAIL_TH}>{t('common.notes')}</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sortedSessions.map((session, idx) => {
                    const sessionDate = new Date(session.date);
                    const isClickable = !!session.id;
                    return (
                      <tr
                        key={session.id ?? `session-${idx}`}
                        className={cn(INVOICE_DETAIL_TBODY_ROW, isClickable && 'clickable')}
                        onClick={() => isClickable && handleSessionClick(session)}
                        onKeyDown={e => {
                          if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleSessionClick(session);
                          }
                        }}
                        role={isClickable ? 'button' : undefined}
                        tabIndex={isClickable ? 0 : undefined}
                      >
                        <td className={INVOICE_DETAIL_TD}>
                          {sessionDate.toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </td>
                        <td className={INVOICE_DETAIL_TD}>
                          {session.duration} {t('invoices.min')}
                        </td>
                        <td className={INVOICE_DETAIL_TD}>{session.price.toFixed(2)} €</td>
                        {sortedSessions.some(s => s.notes) && (
                          <td className={INVOICE_DETAIL_TD}>{session.notes || '-'}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className={INVOICE_DETAIL_TFOOT}>
                  <tr>
                    <td className={INVOICE_DETAIL_TFOOT_TD}>
                      <strong>{t('invoices.total')}</strong>
                    </td>
                    <td className={INVOICE_DETAIL_TFOOT_TD}>
                      <strong>
                        {invoice.totalDuration} {t('invoices.min')}
                      </strong>
                    </td>
                    <td className={INVOICE_DETAIL_TFOOT_TD}>
                      <strong>{invoice.totalAmount.toFixed(2)} €</strong>
                    </td>
                    {sortedSessions.some(s => s.notes) && (
                      <td className={INVOICE_DETAIL_TFOOT_TD}></td>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Actions */}
          <div className={INVOICE_DETAIL_ACTIONS}>
            <Button
              type="button"
              variant="primary"
              onClick={() => invoice.id && onResave(invoice.id)}
            >
              {t('invoices.regenerate')}
            </Button>
            {invoice.savedPath && (
              <Button type="button" variant="secondary" onClick={handleOpenEmailModal}>
                ✉️ {t('email.sendByEmail')}
              </Button>
            )}
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (invoice.id) {
                  setConfirmDelete(true);
                }
              }}
            >
              {t('common.delete')}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        isOpen={confirmDelete}
        title={t('invoices.deleteDetailTitle')}
        message={t('invoices.deleteDetailMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={() => {
          if (invoice?.id) {
            onDelete(invoice.id);
          }
          setConfirmDelete(false);
        }}
        onCancel={() => setConfirmDelete(false)}
      />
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
      <EditAppointmentModal
        appointment={viewingAppointment}
        isOpen={viewingAppointment !== null}
        onClose={() => setViewingAppointment(null)}
        onSave={async () => {
          /* No refresh needed - invoice stores snapshot of sessions */
        }}
      />
    </div>
  );
};

export default InvoiceDetailModal;
