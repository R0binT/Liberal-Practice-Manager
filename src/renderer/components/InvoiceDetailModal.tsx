import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';

import EmailComposeModal from './EmailComposeModal';
import { ConfirmDialog } from './shared';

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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content invoice-detail-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <h2>{t('invoices.detailsTitle')}</h2>
            <span className={`payment-status-badge ${isPaid ? 'paid' : 'unpaid'}`}>
              {isPaid ? t('invoices.paid') : t('invoices.pending')}
            </span>
            {isPaid && invoice.paymentMethod && (
              <span className="payment-method-badge">
                {paymentMethodLabels[invoice.paymentMethod]}
              </span>
            )}
          </div>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="invoice-detail-content">
          {/* Patient Info */}
          <div className="invoice-detail-section">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <h3 className="invoice-detail-section-title" style={{ margin: 0 }}>
                {t('invoices.patient')}
              </h3>
              {onViewPatient && invoice.patientId && (
                <button
                  className="btn btn-primary btn-small"
                  onClick={() => {
                    onViewPatient(invoice.patientId!);
                    onClose();
                  }}
                >
                  {t('invoices.viewPatient')}
                </button>
              )}
            </div>
            <div className="invoice-detail-info">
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
          <div className="invoice-detail-section">
            {invoice.invoiceIdentifier && (
              <div className="invoice-detail-info" style={{ marginBottom: '1rem' }}>
                <p style={{ margin: 0 }}>
                  <strong>{t('invoices.invoiceIdentifier') || 'Identifiant'}:</strong>{' '}
                  {invoice.invoiceIdentifier}
                </p>
              </div>
            )}
            <h3 className="invoice-detail-section-title">{t('invoices.invoiceInfo')}</h3>
            <div className="invoice-detail-info">
              {invoice.invoiceIdentifier && (
                <p>
                  <strong>Identifiant:</strong> {invoice.invoiceIdentifier}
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
                  <button
                    className="btn btn-secondary btn-small"
                    onClick={() => window.electronAPI.shell.showItemInFolder(invoice.savedPath!)}
                  >
                    {t('invoices.openFile')}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Sessions List */}
          <div className="invoice-detail-section">
            <h3 className="invoice-detail-section-title">{t('invoices.appointmentsList')}</h3>
            <div className="invoice-detail-sessions">
              <table className="invoice-detail-table">
                <thead>
                  <tr>
                    <th>{t('invoices.date')}</th>
                    <th>{t('invoices.duration')}</th>
                    <th>{t('invoices.price')}</th>
                    {sortedSessions.some(s => s.notes) && <th>{t('common.notes')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {sortedSessions.map(session => {
                    const sessionDate = new Date(session.date);
                    return (
                      <tr key={session.id}>
                        <td>
                          {sessionDate.toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </td>
                        <td>
                          {session.duration} {t('invoices.min')}
                        </td>
                        <td>{session.price.toFixed(2)} €</td>
                        {sortedSessions.some(s => s.notes) && <td>{session.notes || '-'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>
                      <strong>{t('invoices.total')}</strong>
                    </td>
                    <td>
                      <strong>
                        {invoice.totalDuration} {t('invoices.min')}
                      </strong>
                    </td>
                    <td>
                      <strong>{invoice.totalAmount.toFixed(2)} €</strong>
                    </td>
                    {sortedSessions.some(s => s.notes) && <td></td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Actions */}
          <div className="invoice-detail-actions">
            <button className="btn btn-primary" onClick={() => invoice.id && onResave(invoice.id)}>
              {t('invoices.regenerate')}
            </button>
            {invoice.savedPath && (
              <button
                className="btn btn-secondary"
                onClick={() => setShowEmailModal(true)}
              >
                ✉️ {t('email.sendByEmail')}
              </button>
            )}
            <button
              className="btn btn-danger"
              onClick={() => {
                if (invoice.id) {
                  setConfirmDelete(true);
                }
              }}
            >
              {t('common.delete')}
            </button>
            <button className="btn btn-secondary" onClick={onClose}>
              {t('common.close')}
            </button>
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
        defaultSubject={
          invoice.invoiceIdentifier
            ? `${t('invoices.invoice')} ${invoice.invoiceIdentifier}`
            : `${t('invoices.invoice')} - ${invoice.patientName || ''}`
        }
        defaultBody={t('email.defaultInvoiceBody', {
          name: invoice.patientName || invoice.manualRecipient?.name || '',
          amount: invoice.totalAmount.toFixed(2),
          identifier: invoice.invoiceIdentifier || '',
        })}
        attachmentPath={invoice.savedPath}
        attachmentName={
          invoice.invoiceIdentifier
            ? `${invoice.invoiceIdentifier}.pdf`
            : `facture-${invoice.patientName || 'document'}.pdf`
        }
      />
    </div>
  );
};

export default InvoiceDetailModal;
