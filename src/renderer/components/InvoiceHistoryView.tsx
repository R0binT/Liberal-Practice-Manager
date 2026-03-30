import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import InvoiceContextMenu from './InvoiceContextMenu';
import InvoiceDetailModal from './InvoiceDetailModal';
import { Button, ConfirmDialog, EmptyState } from './shared';

interface InvoiceHistoryViewProps {
  onViewPatient?: (patientId: number) => void;
}

const InvoiceHistoryView: React.FC<InvoiceHistoryViewProps> = ({ onViewPatient }) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    invoiceId: number;
  } | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; invoiceId: number } | null>(
    null
  );

  const loadInvoiceHistory = async () => {
    try {
      const loadedInvoices = await window.electronAPI.invoices.getAll();
      setInvoices(loadedInvoices);
    } catch (error) {
      console.error('Error loading invoice history:', error);
      showError(t('invoices.loadError'));
    }
  };

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: load data on mount */
    loadInvoiceHistory();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const handleResave = async (invoiceId: number) => {
    try {
      const invoice = await window.electronAPI.invoices.getById(invoiceId);
      if (!invoice) {
        showError(t('invoices.notFound'));
        return;
      }

      const result = await window.electronAPI.invoices.regenerate(invoiceId);
      if (result.success && result.path) {
        const invoiceData = {
          patientId: invoice.patientId,
          patientName: invoice.patientName,
          manualRecipient: invoice.manualRecipient,
          recipientTopInfoSegments: invoice.recipientTopInfoSegments,
          recipientDisplayFields: invoice.recipientDisplayFields,
          sessions: invoice.sessions,
          totalAmount: invoice.totalAmount,
          totalDuration: invoice.totalDuration,
          periodStart: invoice.periodStart,
          periodEnd: invoice.periodEnd,
        };

        const saveResult = await window.electronAPI.pdf.save(result.path, invoiceData, invoiceId);
        if (saveResult.success && !saveResult.cancelled) {
          showSuccess(t('invoices.resaveSuccess'));
          loadInvoiceHistory();
        } else if (saveResult.cancelled) {
          // User cancelled, that's fine
        } else {
          showError(`${t('common.error')}: ${saveResult.error || t('invoices.resaveError')}`);
        }
      } else {
        showError(`${t('common.error')}: ${result.error || t('invoices.regenerateError')}`);
      }
    } catch (error) {
      console.error('Error resaving invoice:', error);
      showError(t('invoices.resaveError2'));
    }
  };

  const handleDelete = (invoiceId: number) => {
    setConfirmDelete({ isOpen: true, invoiceId });
  };

  const confirmDeleteInvoice = async () => {
    if (!confirmDelete) return;
    try {
      const success = await window.electronAPI.invoices.delete(confirmDelete.invoiceId);
      if (success) {
        showSuccess(t('invoices.deleteSuccess'));
        loadInvoiceHistory();
      } else {
        showError(t('invoices.deleteError'));
      }
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting invoice:', error);
      showError(t('invoices.deleteError2'));
      setConfirmDelete(null);
    }
  };

  const handlePaymentStatusChange = async (
    invoiceId: number,
    paymentStatus: PaymentStatus,
    paymentMethod?: PaymentMethod
  ) => {
    try {
      const updateData: Partial<Invoice> = {
        paymentStatus,
        paymentMethod: paymentStatus === PaymentStatus.PAID ? paymentMethod : undefined,
        paidAt: paymentStatus === PaymentStatus.PAID ? new Date().toISOString() : undefined,
      };
      await window.electronAPI.invoices.update(invoiceId, updateData);
      loadInvoiceHistory();
      showSuccess(t('invoices.paymentStatusUpdated', { id: invoiceId }));
    } catch (error) {
      console.error('Error updating payment status:', error);
      showError(t('invoices.paymentStatusError'));
    }
  };

  const handleContextMenu = (e: React.MouseEvent, invoiceId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      invoiceId,
    });
  };

  const handleMarkAsPaid = (invoiceId: number, method: PaymentMethod) => {
    handlePaymentStatusChange(invoiceId, PaymentStatus.PAID, method);
  };

  const handleMarkAsUnpaid = (invoiceId: number) => {
    handlePaymentStatusChange(invoiceId, PaymentStatus.UNPAID);
  };

  return (
    <div className="view active">
      <div className="view-header">
        <h2>{t('invoices.title')}</h2>
      </div>
      <div className="list-container list-container--page-bg">
        {invoices.length === 0 ? (
          <EmptyState description={t('invoices.noInvoices')} />
        ) : (
          invoices.map(invoice => {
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
                ? `${t('common.period')}: ${new Date(invoice.periodStart).toLocaleDateString('fr-FR')} - ${new Date(invoice.periodEnd).toLocaleDateString('fr-FR')}`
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

            return (
              <div
                key={invoice.id}
                className={`invoice-item ${isPaid ? 'invoice-paid' : 'invoice-unpaid'}`}
                onClick={() => invoice && setViewingInvoice(invoice)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    invoice && setViewingInvoice(invoice);
                  }
                }}
                onContextMenu={e => {
                  e.stopPropagation();
                  invoice.id && handleContextMenu(e, invoice.id);
                }}
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
              >
                <div className="invoice-header">
                  <div className="invoice-info">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3>{invoice.patientName || invoice.manualRecipient?.name || '-'}</h3>
                      <span className={`payment-status-badge ${isPaid ? 'paid' : 'unpaid'}`}>
                        {isPaid ? t('invoices.paid') : t('invoices.pending')}
                      </span>
                      {isPaid && invoice.paymentMethod && (
                        <span className="payment-method-badge">
                          {paymentMethodLabels[invoice.paymentMethod]}
                        </span>
                      )}
                    </div>
                    {invoice.invoiceIdentifier && (
                      <p
                        className="invoice-identifier"
                        style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}
                      >
                        {invoice.invoiceIdentifier}
                      </p>
                    )}
                    <p className="invoice-date">{formattedDate}</p>
                    {periodText && <p className="invoice-period">{periodText}</p>}
                    {isPaid && invoice.paidAt && (
                      <p className="invoice-paid-date">
                        {t('invoices.paidOn')}{' '}
                        {new Date(invoice.paidAt).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </p>
                    )}
                  </div>
                  <div className="invoice-amount">
                    <strong>{invoice.totalAmount.toFixed(2)} €</strong>
                    <p className="invoice-sessions">
                      {invoice.sessions.length} {t('invoices.appointments')}
                    </p>
                  </div>
                </div>
                <div className="invoice-actions" onClick={e => e.stopPropagation()}>
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={() => setViewingInvoice(invoice)}
                  >
                    {t('invoices.viewDetails')}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {contextMenu && (
        <InvoiceContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          isOpen={contextMenu !== null}
          isPaid={(() => {
            const invoice = invoices.find(inv => inv.id === contextMenu.invoiceId);
            return invoice?.paymentStatus === PaymentStatus.PAID;
          })()}
          currentPaymentMethod={(() => {
            const invoice = invoices.find(inv => inv.id === contextMenu.invoiceId);
            return invoice?.paymentMethod;
          })()}
          onClose={() => setContextMenu(null)}
          onMarkAsPaid={method => contextMenu && handleMarkAsPaid(contextMenu.invoiceId, method)}
          onMarkAsUnpaid={() => contextMenu && handleMarkAsUnpaid(contextMenu.invoiceId)}
        />
      )}

      <InvoiceDetailModal
        invoice={viewingInvoice}
        isOpen={viewingInvoice !== null}
        onClose={() => setViewingInvoice(null)}
        onResave={async invoiceId => {
          await handleResave(invoiceId);
          setViewingInvoice(null);
        }}
        onDelete={async invoiceId => {
          await handleDelete(invoiceId);
          setViewingInvoice(null);
        }}
        onViewPatient={onViewPatient}
      />
      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title={t('invoices.deleteTitle')}
        message={t('invoices.deleteMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={confirmDeleteInvoice}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};

export default InvoiceHistoryView;
