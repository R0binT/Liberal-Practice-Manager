import ClearIcon from '@mui/icons-material/Clear';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getPatientById } from '@/application-client/patients-client';
import { savePdf } from '@/application-client/pdf-client';
import {
  deleteQuote,
  getQuoteById,
  listQuotesPage,
  regenerateQuote,
} from '@/application-client/quotes-client';
import { showItemInFolder } from '@/application-client/shell-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { Quote, QuoteListPageResult } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';

import EmailComposeModal from './EmailComposeModal';
import {
  ConfirmDialog,
  DatePicker,
  EmptyState,
  SearchableSelect,
  ToolbarFilterFieldHeading,
} from './shared';

const QUOTE_FOOTER_CONTROL_HEIGHT_PX = 36;
const QUOTE_FOOTER_PAGE_SIZE_WIDTH_PX = 72;
const MAX_PATIENT_SELECT_OPTIONS = 10;

interface QuotesHistoryViewProps {
  onViewPatient?: (patientId: number) => void;
}

const QuotesHistoryView: React.FC<QuotesHistoryViewProps> = ({ onViewPatient }) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [quotesPage, setQuotesPage] = useState<QuoteListPageResult>({
    quotes: [],
    totalCount: 0,
    patientNames: [],
  });
  const [patientSearch, setPatientSearch] = useState('');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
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
    patientDisplayName?: string;
    documentType?: 'quote';
    documentIdentifier?: string;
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
        const patient = await getPatientById(viewingQuote.patientId);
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
      patientDisplayName: fullName || undefined,
      documentType: 'quote',
      documentIdentifier: viewingQuote.quoteIdentifier || undefined,
    });
    setShowEmailModal(true);
  };

  const loadQuoteHistory = async () => {
    try {
      const page = await listQuotesPage({
        patientNameQuery: patientSearch,
        createdFrom,
        createdTo,
        page: currentPage,
        pageSize,
      });
      setQuotesPage(page);
    } catch (error) {
      console.error('Error loading quote history:', error);
      showError(t('quotes.loadError'));
    }
  };

  useEffect(() => {
    void loadQuoteHistory();
  }, [patientSearch, createdFrom, createdTo, currentPage, pageSize]);

  const totalCount = quotesPage.totalCount;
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

  const visibleQuotes = quotesPage.quotes;

  const hasActiveFilters =
    patientSearch.trim().length > 0 || createdFrom.trim().length > 0 || createdTo.trim().length > 0;

  const patientFilterOptions = useMemo(() => {
    return quotesPage.patientNames
      .slice(0, MAX_PATIENT_SELECT_OPTIONS)
      .map(name => ({ value: name.toLowerCase(), label: name }));
  }, [quotesPage.patientNames]);

  const handleResave = async (quoteId: number) => {
    try {
      const quote = await getQuoteById(quoteId);
      if (!quote) {
        showError(t('quotes.notFound'));
        return;
      }

      const result = await regenerateQuote(quoteId);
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

        const saveResult = await savePdf(result.path, undefined, undefined, quoteData, quoteId);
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
      const success = await deleteQuote(confirmDelete.quoteId);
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
    void showItemInFolder(filePath);
  };

  const listBody =
    totalCount === 0 ? (
      <EmptyState
        description={hasActiveFilters ? t('quotes.noQuotesFiltered') : t('quotes.noQuotes')}
      />
    ) : (
      visibleQuotes.map(quote => {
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
                <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                  {recipientName}
                </Typography>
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
              <Box sx={pageLayoutSx.invoiceAmountColumn}>
                <Box sx={pageLayoutSx.invoiceAmount}>
                  <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                    {quote.totalAmount.toFixed(2)} €
                  </Typography>
                  <Typography component="p" sx={pageLayoutSx.invoiceSessions}>
                    {quote.sessions.length} {t('invoices.appointments')}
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
                      handleViewDetails(quote);
                    }}
                  >
                    {t('quotes.viewDetails')}
                  </Button>
                </Box>
              </Box>
            </Box>
          </Box>
        );
      })
    );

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
                htmlFor="quotes-history-patient-search"
                label={t('quotes.filterBarPatientHeading')}
                hintId="quotes-history-patient-hint"
                hintText={t('quotes.filterBarPatientHint')}
                hintTriggerAria={t('quotes.filterBarHintTriggerAria')}
              />
              <SearchableSelect
                id="quotes-history-patient-search"
                label={t('quotes.filterBarPatientHeading')}
                placeholder={t('quotes.searchPatientPlaceholder')}
                searchPlaceholder={t('quotes.searchPatientPlaceholder')}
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
                htmlFor="quotes-history-created-from"
                label={t('quotes.filterBarFromHeading')}
                hintId="quotes-history-created-from-hint"
                hintText={t('quotes.filterBarCreatedFromHint')}
                hintTriggerAria={t('quotes.filterBarHintTriggerAria')}
              />
              <DatePicker
                id="quotes-history-created-from"
                name="quotes-history-created-from"
                label={t('quotes.filterBarCreatedFromLabel')}
                ariaLabel={t('quotes.filterBarCreatedFromLabel')}
                placeholder={t('common.dateInputPlaceholder')}
                value={createdFrom}
                onChange={e => setCreatedFrom(e.target.value)}
                fullWidth
                hiddenLabel
                sx={{ width: '100%' }}
                InputProps={{
                  inputProps: { 'aria-describedby': 'quotes-history-created-from-hint' },
                  endAdornment: createdFrom ? (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        size="small"
                        aria-label={t('quotes.clearCreatedFrom')}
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
                htmlFor="quotes-history-created-to"
                label={t('quotes.filterBarToHeading')}
                hintId="quotes-history-created-to-hint"
                hintText={t('quotes.filterBarCreatedToHint')}
                hintTriggerAria={t('quotes.filterBarHintTriggerAria')}
              />
              <DatePicker
                id="quotes-history-created-to"
                name="quotes-history-created-to"
                label={t('quotes.filterBarCreatedToLabel')}
                ariaLabel={t('quotes.filterBarCreatedToLabel')}
                placeholder={t('common.dateInputPlaceholder')}
                value={createdTo}
                onChange={e => setCreatedTo(e.target.value)}
                fullWidth
                hiddenLabel
                sx={{ width: '100%' }}
                InputProps={{
                  inputProps: { 'aria-describedby': 'quotes-history-created-to-hint' },
                  endAdornment: createdTo ? (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        size="small"
                        aria-label={t('quotes.clearCreatedTo')}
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
              onClick={() => void loadQuoteHistory()}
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
              {t('quotes.paginationSummary', {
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
                id="quotes-page-size"
                select
                label={t('quotes.rowsPerPageShort')}
                size="small"
                variant="outlined"
                value={String(pageSize)}
                onChange={event => setPageSize(Number(event.target.value))}
                margin="none"
                SelectProps={{
                  inputProps: {
                    'aria-label': t('quotes.rowsPerPage'),
                  },
                }}
                InputLabelProps={{
                  shrink: true,
                  title: t('quotes.rowsPerPage'),
                  sx: { fontSize: '0.75rem' },
                }}
                sx={{
                  width: QUOTE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  minWidth: QUOTE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  maxWidth: QUOTE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  flexShrink: 0,
                  '& .MuiOutlinedInput-root': {
                    height: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
                    minHeight: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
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
                  height: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('quotes.paginationPrev')}
              >
                {t('quotes.paginationPrev')}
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
                  height: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: QUOTE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('quotes.paginationNext')}
              >
                {t('quotes.paginationNext')}
              </Button>
            </Box>
          </>
        }
      >
        {listBody}
      </FeatureListPageCard>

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
                    <Typography component="p" variant="body2" sx={{ m: 0 }}>
                      <strong>{t('invoices.name')}:</strong> {viewingQuote.patientName}
                    </Typography>
                  ) : viewingQuote.manualRecipient?.name ? (
                    <>
                      <Typography component="p" variant="body2" sx={{ m: 0 }}>
                        <strong>{t('invoices.name')}:</strong> {viewingQuote.manualRecipient.name}
                      </Typography>
                      {viewingQuote.manualRecipient.address && (
                        <Typography component="p" variant="body2" sx={{ m: 0 }}>
                          {viewingQuote.manualRecipient.address}
                        </Typography>
                      )}
                      {viewingQuote.manualRecipient.postalCode &&
                        viewingQuote.manualRecipient.city && (
                          <Typography component="p" variant="body2" sx={{ m: 0 }}>
                            {viewingQuote.manualRecipient.postalCode}{' '}
                            {viewingQuote.manualRecipient.city}
                          </Typography>
                        )}
                    </>
                  ) : (
                    <Typography component="p" variant="body2" sx={{ m: 0 }}>
                      <strong>{t('invoices.name')}:</strong> -
                    </Typography>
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
                    <Typography component="p" variant="body2" sx={{ m: 0 }}>
                      <strong>{t('quotes.identifier')}:</strong>{' '}
                      {viewingQuote.quoteIdentifier.toUpperCase()}
                    </Typography>
                  )}
                  <Typography component="p" variant="body2">
                    <strong>{t('invoices.creationDate')}:</strong>{' '}
                    {new Date(viewingQuote.createdAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Typography>
                  {viewingQuote.quoteValidityDays && (
                    <Typography component="p" variant="body2">
                      <strong>{t('quotes.validity')}:</strong> {viewingQuote.quoteValidityDays}{' '}
                      {t('quotes.days')}
                    </Typography>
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
                  <Typography component="p" variant="body2">
                    <strong>{t('invoices.totalAmount')}:</strong>{' '}
                    {viewingQuote.totalAmount.toFixed(2)} €
                  </Typography>
                  <Typography component="p" variant="body2">
                    <strong>{t('invoices.totalDuration')}:</strong> {viewingQuote.totalDuration}{' '}
                    {t('invoices.min')}
                  </Typography>
                </Box>
              </Box>

              {viewingQuote.paymentConditions && (
                <Box sx={pageLayoutSx.invoiceDetailSection}>
                  <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                    {t('quotes.paymentConditions')}
                  </Typography>
                  <Box sx={pageLayoutSx.invoiceDetailInfo}>
                    <Typography component="p" variant="body2" sx={{ m: 0, whiteSpace: 'pre-wrap' }}>
                      {viewingQuote.paymentConditions}
                    </Typography>
                  </Box>
                </Box>
              )}

              {viewingQuote.savedPath && (
                <Box sx={pageLayoutSx.invoiceDetailSection}>
                  <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
                    {t('invoices.file')}
                  </Typography>
                  <Box sx={pageLayoutSx.invoiceDetailInfo}>
                    <Typography component="p" variant="body2">
                      <strong>{t('invoices.file')}:</strong> {viewingQuote.savedPath}
                    </Typography>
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
          patientDisplayName={emailModalDefaults.patientDisplayName}
          documentType={emailModalDefaults.documentType}
          documentIdentifier={emailModalDefaults.documentIdentifier}
        />
      )}
    </FeaturePageLayout>
  );
};

export default QuotesHistoryView;
