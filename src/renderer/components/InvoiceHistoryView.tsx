import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import InvoiceContextMenu from './InvoiceContextMenu';
import InvoiceDetailModal from './InvoiceDetailModal';
import { ConfirmDialog, EmptyState } from './shared';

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

  const fetchInvoiceHistory = async (): Promise<Invoice[]> => {
    return window.electronAPI.invoices.getAll();
  };

  const loadInvoiceHistory = async (): Promise<void> => {
    try {
      const loadedInvoices = await fetchInvoiceHistory();
      setInvoices(loadedInvoices);
    } catch (error: unknown) {
      console.error('Error loading invoice history:', error);
      showError(t('invoices.loadError'));
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const executeLoadInvoiceHistory = async (): Promise<void> => {
      try {
        const loadedInvoices = await fetchInvoiceHistory();
        if (isCancelled) return;
        setInvoices(loadedInvoices);
      } catch (error: unknown) {
        if (isCancelled) return;
        console.error('Error loading invoice history:', error);
        showError(t('invoices.loadError'));
      }
    };

    void executeLoadInvoiceHistory();

    return () => {
      isCancelled = true;
    };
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
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {t('invoices.title')}
        </Typography>
      </Box>
      <Box sx={[layoutSx.listContainer, layoutSx.listContainerPageBg]}>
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
              <Box
                key={invoice.id}
                sx={[
                  pageLayoutSx.invoiceItem,
                  isPaid ? pageLayoutSx.invoiceItemPaid : pageLayoutSx.invoiceItemUnpaid,
                  { cursor: 'pointer' },
                ]}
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
              >
                <Box sx={pageLayoutSx.invoiceHeader}>
                  <Box sx={pageLayoutSx.invoiceInfo}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                      <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                        {invoice.patientName || invoice.manualRecipient?.name || '-'}
                      </Typography>
                      <Box
                        component="span"
                        sx={[
                          layoutSx.paymentStatusBadge,
                          isPaid
                            ? layoutSx.paymentStatusBadgePaid
                            : layoutSx.paymentStatusBadgeUnpaid,
                        ]}
                      >
                        {isPaid ? t('invoices.paid') : t('invoices.pending')}
                      </Box>
                      {isPaid && invoice.paymentMethod && (
                        <Box component="span" sx={layoutSx.paymentMethodBadge}>
                          {paymentMethodLabels[invoice.paymentMethod]}
                        </Box>
                      )}
                    </Box>
                    {invoice.invoiceIdentifier && (
                      <Typography component="p" sx={pageLayoutSx.invoiceIdentifier}>
                        {invoice.invoiceIdentifier}
                      </Typography>
                    )}
                    <Typography component="p" sx={pageLayoutSx.invoiceDate}>
                      {formattedDate}
                    </Typography>
                    {periodText && (
                      <Typography component="p" sx={pageLayoutSx.invoicePeriod}>
                        {periodText}
                      </Typography>
                    )}
                    {isPaid && invoice.paidAt && (
                      <Typography component="p" sx={pageLayoutSx.invoicePaidDate}>
                        {t('invoices.paidOn')}{' '}
                        {new Date(invoice.paidAt).toLocaleDateString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </Typography>
                    )}
                  </Box>
                  <Box sx={pageLayoutSx.invoiceAmount}>
                    <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                      {invoice.totalAmount.toFixed(2)} €
                    </Typography>
                    <Typography component="p" sx={pageLayoutSx.invoiceSessions}>
                      {invoice.sessions.length} {t('invoices.appointments')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={pageLayoutSx.invoiceActions} onClick={e => e.stopPropagation()}>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    size="small"
                    onClick={() => setViewingInvoice(invoice)}
                  >
                    {t('invoices.viewDetails')}
                  </Button>
                </Box>
              </Box>
            );
          })
        )}
      </Box>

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
    </Box>
  );
};

export default InvoiceHistoryView;
