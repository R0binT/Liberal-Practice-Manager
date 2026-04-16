import ClearIcon from '@mui/icons-material/Clear';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  deleteInvoice,
  getInvoiceById,
  listInvoicesPage,
  regenerateInvoice,
  updateInvoice,
} from '@/application-client/invoices-client';
import { savePdf } from '@/application-client/pdf-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import InvoiceContextMenu from './InvoiceContextMenu';
import InvoiceDetailModal from './InvoiceDetailModal';
import {
  Badge,
  ConfirmDialog,
  DatePicker,
  EmptyState,
  SearchableSelect,
  ToolbarFilterFieldHeading,
} from './shared';

const INVOICE_FOOTER_CONTROL_HEIGHT_PX = 36;
const INVOICE_FOOTER_PAGE_SIZE_WIDTH_PX = 72;
const MAX_PATIENT_SELECT_OPTIONS = 10;

interface InvoiceHistoryViewProps {
  onViewPatient?: (patientId: number) => void;
}

const InvoiceHistoryView: React.FC<InvoiceHistoryViewProps> = ({ onViewPatient }) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [patientSearch, setPatientSearch] = useState('');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    invoiceId: number;
  } | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; invoiceId: number } | null>(
    null
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(currentPage, totalPages - 1);

  useEffect(() => {
    if (currentPage !== clampedPage) {
      setCurrentPage(clampedPage);
    }
  }, [currentPage, clampedPage]);

  useEffect(() => {
    setCurrentPage(0);
  }, [patientSearch, createdFrom, createdTo]);

  useEffect(() => {
    let isCancelled = false;
    const run = async (): Promise<void> => {
      try {
        const { invoices: rows, totalCount: count } = await listInvoicesPage({
          patientNameQuery: patientSearch,
          createdFrom,
          createdTo,
          page: clampedPage,
          pageSize,
        });
        if (isCancelled) {
          return;
        }
        setInvoices(rows);
        setTotalCount(count);
      } catch (error: unknown) {
        if (isCancelled) {
          return;
        }
        console.error('Error loading invoice history:', error);
        showError(t('invoices.loadError'));
      }
    };
    void run();
    return () => {
      isCancelled = true;
    };
  }, [clampedPage, pageSize, patientSearch, createdFrom, createdTo, showError, t]);

  const handleResave = async (invoiceId: number) => {
    try {
      const invoice = await getInvoiceById(invoiceId);
      if (!invoice) {
        showError(t('invoices.notFound'));
        return;
      }

      const result = await regenerateInvoice(invoiceId);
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

        const saveResult = await savePdf(result.path, invoiceData, invoiceId);
        if (saveResult.success && !saveResult.cancelled) {
          showSuccess(t('invoices.resaveSuccess'));
          const { invoices: rows, totalCount: count } = await listInvoicesPage({
            patientNameQuery: patientSearch,
            createdFrom,
            createdTo,
            page: clampedPage,
            pageSize,
          });
          setInvoices(rows);
          setTotalCount(count);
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
      const success = await deleteInvoice(confirmDelete.invoiceId);
      if (success) {
        showSuccess(t('invoices.deleteSuccess'));
        const { invoices: rows, totalCount: count } = await listInvoicesPage({
          patientNameQuery: patientSearch,
          createdFrom,
          createdTo,
          page: clampedPage,
          pageSize,
        });
        setInvoices(rows);
        setTotalCount(count);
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
      await updateInvoice(invoiceId, updateData);
      const { invoices: rows, totalCount: count } = await listInvoicesPage({
        patientNameQuery: patientSearch,
        createdFrom,
        createdTo,
        page: clampedPage,
        pageSize,
      });
      setInvoices(rows);
      setTotalCount(count);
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

  const hasActiveFilters =
    patientSearch.trim().length > 0 || createdFrom.trim().length > 0 || createdTo.trim().length > 0;

  const patientFilterOptions = React.useMemo(() => {
    const unique = new Map<string, { value: string; label: string }>();
    invoices.forEach(invoice => {
      const label = (invoice.patientName || invoice.manualRecipient?.name || '').trim();
      if (!label) {
        return;
      }
      const key = label.toLowerCase();
      if (!unique.has(key)) {
        unique.set(key, { value: key, label });
      }
    });
    return Array.from(unique.values()).slice(0, MAX_PATIENT_SELECT_OPTIONS);
  }, [invoices]);

  const listBody =
    totalCount === 0 ? (
      <EmptyState
        description={hasActiveFilters ? t('invoices.noInvoicesFiltered') : t('invoices.noInvoices')}
      />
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
            sx={[pageLayoutSx.invoiceItem, { cursor: 'pointer' }]}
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
                <Box sx={layoutSx.uiCluster}>
                  <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                    {invoice.patientName || invoice.manualRecipient?.name || '-'}
                  </Typography>
                  <Badge variant={isPaid ? 'paid' : 'unpaid'}>
                    {isPaid ? t('invoices.paid') : t('invoices.pending')}
                  </Badge>
                  {isPaid && invoice.paymentMethod && (
                    <Badge variant="payment-method">
                      {paymentMethodLabels[invoice.paymentMethod]}
                    </Badge>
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
              <Box sx={pageLayoutSx.invoiceAmountColumn}>
                <Box sx={pageLayoutSx.invoiceAmount}>
                  <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                    {invoice.totalAmount.toFixed(2)} €
                  </Typography>
                  <Typography component="p" sx={pageLayoutSx.invoiceSessions}>
                    {invoice.sessions.length} {t('invoices.appointments')}
                  </Typography>
                </Box>
                <Box sx={pageLayoutSx.invoiceActions}>
                  <Button
                    type="button"
                    variant="outlined"
                    color="primary"
                    size="small"
                    onClick={e => {
                      e.stopPropagation();
                      setViewingInvoice(invoice);
                    }}
                  >
                    {t('invoices.viewDetails')}
                  </Button>
                </Box>
              </Box>
            </Box>
          </Box>
        );
      })
    );

  const handleReload = async (): Promise<void> => {
    try {
      const { invoices: rows, totalCount: count } = await listInvoicesPage({
        patientNameQuery: patientSearch,
        createdFrom,
        createdTo,
        page: clampedPage,
        pageSize,
      });
      setInvoices(rows);
      setTotalCount(count);
    } catch (error: unknown) {
      console.error('Error loading invoice history:', error);
      showError(t('invoices.loadError'));
    }
  };

  return (
    <FeaturePageLayout>
      <FeatureListPageCard
        scrollResetDeps={[patientSearch, createdFrom, createdTo, pageSize, clampedPage]}
        toolbar={
          <Box sx={pageLayoutSx.filterControlsToolbar}>
            <Stack
              spacing={0.75}
              sx={{
                flex: { xs: '1 1 100%', md: '1 1 0' },
                minWidth: { xs: '100%', md: 200 },
                maxWidth: { xs: '100%', md: 320 },
              }}
            >
              <ToolbarFilterFieldHeading
                htmlFor="invoice-history-patient-search"
                label={t('invoices.filterBarPatientHeading')}
                hintId="invoice-history-patient-hint"
                hintText={t('invoices.filterBarPatientHint')}
                hintTriggerAria={t('invoices.filterBarHintTriggerAria')}
              />
              <SearchableSelect
                id="invoice-history-patient-search"
                label={t('invoices.filterBarPatientHeading')}
                placeholder={t('invoices.searchPatientPlaceholder')}
                searchPlaceholder={t('invoices.searchPatientPlaceholder')}
                value={null}
                inputValue={patientSearch}
                options={patientFilterOptions}
                onInputValueChange={setPatientSearch}
                onSearch={setPatientSearch}
                onSelect={value => {
                  const selected = patientFilterOptions.find(option => option.value === value);
                  setPatientSearch(selected?.label ?? '');
                }}
                skipBuiltInOptionFilter
                compact
              />
            </Stack>
            <Stack
              spacing={0.75}
              sx={{
                flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 188px' },
                minWidth: { xs: 'min(100%, 168px)', sm: 176 },
                maxWidth: { sm: 220 },
              }}
            >
              <ToolbarFilterFieldHeading
                htmlFor="invoice-history-created-from"
                label={t('invoices.filterBarFromHeading')}
                hintId="invoice-history-created-from-hint"
                hintText={t('invoices.filterBarCreatedFromHint')}
                hintTriggerAria={t('invoices.filterBarHintTriggerAria')}
              />
              <DatePicker
                id="invoice-history-created-from"
                name="invoice-history-created-from"
                label={t('invoices.filterBarCreatedFromLabel')}
                ariaLabel={t('invoices.filterBarCreatedFromLabel')}
                placeholder={t('common.dateInputPlaceholder')}
                value={createdFrom}
                onChange={e => setCreatedFrom(e.target.value)}
                fullWidth
                hiddenLabel
                sx={{ width: '100%' }}
                InputProps={{
                  inputProps: { 'aria-describedby': 'invoice-history-created-from-hint' },
                  endAdornment: createdFrom ? (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        size="small"
                        aria-label={t('invoices.clearCreatedFrom')}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => setCreatedFrom('')}
                      >
                        <ClearIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                }}
              />
            </Stack>
            <Stack
              spacing={0.75}
              sx={{
                flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 188px' },
                minWidth: { xs: 'min(100%, 168px)', sm: 176 },
                maxWidth: { sm: 220 },
              }}
            >
              <ToolbarFilterFieldHeading
                htmlFor="invoice-history-created-to"
                label={t('invoices.filterBarToHeading')}
                hintId="invoice-history-created-to-hint"
                hintText={t('invoices.filterBarCreatedToHint')}
                hintTriggerAria={t('invoices.filterBarHintTriggerAria')}
              />
              <DatePicker
                id="invoice-history-created-to"
                name="invoice-history-created-to"
                label={t('invoices.filterBarCreatedToLabel')}
                ariaLabel={t('invoices.filterBarCreatedToLabel')}
                placeholder={t('common.dateInputPlaceholder')}
                value={createdTo}
                onChange={e => setCreatedTo(e.target.value)}
                fullWidth
                hiddenLabel
                sx={{ width: '100%' }}
                InputProps={{
                  inputProps: { 'aria-describedby': 'invoice-history-created-to-hint' },
                  endAdornment: createdTo ? (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        size="small"
                        aria-label={t('invoices.clearCreatedTo')}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => setCreatedTo('')}
                      >
                        <ClearIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                }}
              />
            </Stack>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              size="small"
              onClick={() => void handleReload()}
              sx={{
                flex: { xs: '1 1 auto', sm: '0 0 auto' },
                height: 40,
                minWidth: 100,
                ml: { xs: 0, md: 'auto' },
              }}
            >
              {t('common.reload')}
            </Button>
          </Box>
        }
        footer={
          <>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ lineHeight: 1.4, pr: { xs: 0, sm: 0.5 } }}
            >
              {t('invoices.paginationSummary', {
                total: totalCount,
                page: clampedPage + 1,
                pages: totalPages,
              })}
            </Typography>
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <TextField
                id="invoice-page-size"
                select
                label={t('invoices.rowsPerPageShort')}
                size="small"
                variant="outlined"
                value={String(pageSize)}
                onChange={event => setPageSize(Number(event.target.value))}
                margin="none"
                SelectProps={{
                  inputProps: {
                    'aria-label': t('invoices.rowsPerPage'),
                  },
                }}
                InputLabelProps={{
                  shrink: true,
                  title: t('invoices.rowsPerPage'),
                  sx: { fontSize: '0.75rem' },
                }}
                sx={{
                  width: INVOICE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  minWidth: INVOICE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  maxWidth: INVOICE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  flexShrink: 0,
                  '& .MuiOutlinedInput-root': {
                    height: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                    minHeight: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                    bgcolor: 'background.paper',
                    fontSize: '0.8125rem',
                    boxSizing: 'border-box',
                  },
                  '& .MuiSelect-select': {
                    py: 0,
                    pl: 0.75,
                    pr: '22px',
                    minHeight: 'unset',
                    display: 'flex',
                    alignItems: 'center',
                    boxSizing: 'border-box',
                  },
                  '& .MuiSelect-icon': {
                    fontSize: '1.125rem',
                    right: 4,
                  },
                }}
              >
                <MenuItem value="25" sx={{ fontSize: '0.8125rem', py: 0.5 }}>
                  25
                </MenuItem>
                <MenuItem value="50" sx={{ fontSize: '0.8125rem', py: 0.5 }}>
                  50
                </MenuItem>
                <MenuItem value="100" sx={{ fontSize: '0.8125rem', py: 0.5 }}>
                  100
                </MenuItem>
              </TextField>
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                size="small"
                onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
                disabled={clampedPage === 0}
                sx={{
                  minWidth: 72,
                  height: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('invoices.paginationPrev')}
              >
                {t('invoices.paginationPrev')}
              </Button>
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                size="small"
                onClick={() => setCurrentPage(prev => Math.min(totalPages - 1, prev + 1))}
                disabled={clampedPage >= totalPages - 1}
                sx={{
                  minWidth: 72,
                  height: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: INVOICE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('invoices.paginationNext')}
              >
                {t('invoices.paginationNext')}
              </Button>
            </Box>
          </>
        }
      >
        {listBody}
      </FeatureListPageCard>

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
        onDelete={invoiceId => {
          handleDelete(invoiceId);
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
    </FeaturePageLayout>
  );
};

export default InvoiceHistoryView;
