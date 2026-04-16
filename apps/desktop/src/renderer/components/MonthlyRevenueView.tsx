import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { listMonthlyRevenuePage } from '@/application-client/billing-client';
import { exportMonthlyRevenueByMonths } from '@/application-client/data-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { pageLayoutSx } from '@/lib/layout-sx';

import type { MonthlyRevenueListPageResult } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import PatientDetailModal from './PatientDetailModal';
import { EmptyState, SearchableSelect } from './shared';

interface PatientMonthlyData {
  patientName: string;
  patientId?: number;
  totalAmount: number;
  totalAppointments: number;
}

interface MonthlyData {
  monthKey: string;
  monthLabel: string;
  patients: PatientMonthlyData[];
  total: number;
  totalAppointments: number;
  /** Total amount from past appointments only (for the most recent month) */
  totalPastAmount?: number;
}

interface MonthlyRevenueViewProps {
  onViewPatient?: (id: number) => void;
}

interface MonthlyRevenuePatientRowProps {
  readonly patient: PatientMonthlyData;
  readonly onOpenPatient: (patientId: number) => void;
  readonly appointmentsLabel: string;
}

const MonthlyRevenuePatientRow: React.FC<MonthlyRevenuePatientRowProps> = React.memo(
  ({ patient, onOpenPatient, appointmentsLabel }) => {
    const isClickable = patient.patientId != null;
    const handleOpenPatient = (): void => {
      if (patient.patientId == null) {
        return;
      }
      onOpenPatient(patient.patientId);
    };
    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (patient.patientId == null) {
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onOpenPatient(patient.patientId);
      }
    };
    return (
      <Box
        sx={[
          pageLayoutSx.monthlyRevenuePatientRow,
          isClickable && pageLayoutSx.monthlyRevenuePatientRowClickable,
        ]}
        role={isClickable ? 'button' : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onClick={isClickable ? handleOpenPatient : undefined}
        onKeyDown={isClickable ? handleKeyDown : undefined}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 0.5,
          }}
        >
          <Typography
            component="strong"
            sx={isClickable ? pageLayoutSx.monthlyRevenuePatientName : undefined}
          >
            {patient.patientName}
          </Typography>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              alignItems: 'center',
            }}
          >
            <Typography variant="body2" color="text.secondary" component="span">
              {patient.totalAppointments} {appointmentsLabel}
            </Typography>
            <Typography
              component="span"
              sx={{ fontWeight: 700, color: 'text.primary', fontSize: '1rem' }}
            >
              {patient.totalAmount.toFixed(2)} €
            </Typography>
          </Box>
        </Box>
      </Box>
    );
  }
);
MonthlyRevenuePatientRow.displayName = 'MonthlyRevenuePatientRow';

const MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX = 36;
const MONTHLY_REVENUE_FOOTER_PAGE_SIZE_WIDTH_PX = 72;
const MAX_PATIENT_SELECT_OPTIONS = 10;

const MonthlyRevenueView: React.FC<MonthlyRevenueViewProps> = ({ onViewPatient }) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [monthlyPage, setMonthlyPage] = useState<MonthlyRevenueListPageResult>({
    months: [],
    monthTotals: [],
    totalCount: 0,
    patientNames: [],
  });
  const [selectedMonthKeys, setSelectedMonthKeys] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilterKey, setMonthFilterKey] = useState('');
  const [monthFilterInputValue, setMonthFilterInputValue] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [detailPatientId, setDetailPatientId] = useState<number | null>(null);
  const appointmentsLabel = t('monthlyRevenue.appointments');
  const hasInitializedSelectionRef = useRef(false);

  const handleOpenPatientDetail = React.useCallback((patientId: number): void => {
    setDetailPatientId(patientId);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const result = await listMonthlyRevenuePage({
        patientNameQuery: searchQuery.trim(),
        monthFilterKey,
        page: currentPage,
        pageSize,
      });
      setMonthlyPage(result);
      const availableMonthKeys = result.monthTotals.map(month => month.monthKey);
      setSelectedMonthKeys(previous => {
        if (!hasInitializedSelectionRef.current) {
          hasInitializedSelectionRef.current = true;
          return new Set(availableMonthKeys);
        }
        return new Set(availableMonthKeys.filter(monthKey => previous.has(monthKey)));
      });
    } catch (error) {
      console.error('Error loading data:', error);
      showError(t('monthlyRevenue.loadError'));
    }
  }, [currentPage, monthFilterKey, pageSize, searchQuery, showError, t]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const formatMonthLabel = useCallback(
    (monthKey: string): string => {
      const [yearPart, monthPart] = monthKey.split('-');
      const year = Number(yearPart);
      const month = Number(monthPart);
      if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
        return monthKey;
      }
      return new Date(year, month - 1, 1).toLocaleDateString(
        i18n.language.startsWith('fr') ? 'fr-FR' : 'en-US',
        { year: 'numeric', month: 'long' }
      );
    },
    [i18n.language]
  );

  const patientFilterOptions = useMemo(
    () =>
      monthlyPage.patientNames
        .slice(0, MAX_PATIENT_SELECT_OPTIONS)
        .map(name => ({ value: name, label: name })),
    [monthlyPage.patientNames]
  );

  const monthFilterOptions = useMemo(
    () =>
      monthlyPage.monthTotals.map(month => ({
        value: month.monthKey,
        label: formatMonthLabel(month.monthKey),
      })),
    [formatMonthLabel, monthlyPage.monthTotals]
  );

  const displayMonthlyData = useMemo<MonthlyData[]>(
    () =>
      monthlyPage.months.map(month => ({
        monthKey: month.monthKey,
        monthLabel: formatMonthLabel(month.monthKey),
        patients: month.patients,
        total: month.total,
        totalAppointments: month.totalAppointments,
        totalPastAmount: month.totalPastAmount,
      })),
    [formatMonthLabel, monthlyPage.months]
  );
  const visibleMonthlyData = displayMonthlyData;
  const totalCount = monthlyPage.totalCount;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(currentPage, totalPages - 1);

  useEffect(() => {
    if (currentPage !== clampedPage) {
      setCurrentPage(clampedPage);
    }
  }, [currentPage, clampedPage]);

  useEffect(() => {
    setCurrentPage(0);
  }, [searchQuery, monthFilterKey, pageSize]);

  // Calculate totals for selected months only (for export)
  const selectedMonthlyData = useMemo(
    () => monthlyPage.monthTotals.filter(month => selectedMonthKeys.has(month.monthKey)),
    [monthlyPage.monthTotals, selectedMonthKeys]
  );
  const selectedFilteredMonthKeys = useMemo(
    () => selectedMonthlyData.map(month => month.monthKey),
    [selectedMonthlyData]
  );

  const grandTotal = useMemo(() => {
    return selectedMonthlyData.reduce((sum, month) => sum + month.total, 0);
  }, [selectedMonthlyData]);

  const grandTotalAppointments = useMemo(() => {
    return selectedMonthlyData.reduce((sum, month) => sum + month.totalAppointments, 0);
  }, [selectedMonthlyData]);

  const handleToggleMonth = (monthKey: string) => {
    const newSelected = new Set(selectedMonthKeys);
    if (newSelected.has(monthKey)) {
      newSelected.delete(monthKey);
    } else {
      newSelected.add(monthKey);
    }
    setSelectedMonthKeys(newSelected);
  };

  const handleSelectAllMonths = () => {
    const allMonthKeys = new Set(monthlyPage.monthTotals.map(m => m.monthKey));
    setSelectedMonthKeys(allMonthKeys);
  };

  const handleDeselectAllMonths = () => {
    setSelectedMonthKeys(new Set());
  };

  const handleExport = async () => {
    if (selectedFilteredMonthKeys.length === 0) {
      showError(t('monthlyRevenue.noMonthsSelected'));
      return;
    }

    setIsExporting(true);
    try {
      const result = await exportMonthlyRevenueByMonths({
        monthKeys: selectedFilteredMonthKeys,
        patientQuery: searchQuery.trim(),
      });
      if (result.success && result.path) {
        showSuccess(t('monthlyRevenue.exportSuccess', { path: result.path }), result.path);
      } else if (result.cancelled) {
        // User cancelled, that's fine
      } else {
        showError(t('monthlyRevenue.exportError', { error: result.error || t('common.error') }));
      }
    } catch (error) {
      console.error('Error exporting monthly revenue:', error);
      showError(t('monthlyRevenue.exportError', { error: t('common.error') }));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <FeaturePageLayout
      actions={
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            size="small"
            onClick={loadData}
            title={t('monthlyRevenue.refresh')}
            sx={{ minHeight: 36, px: 1.25 }}
          >
            🔄 {t('monthlyRevenue.refresh')}
          </Button>
          <Button
            type="button"
            variant="contained"
            color="primary"
            size="small"
            onClick={handleExport}
            disabled={selectedFilteredMonthKeys.length === 0 || isExporting}
            sx={{ minHeight: 36, px: 1.25 }}
          >
            {isExporting ? t('common.loading') : `📊 ${t('monthlyRevenue.exportToExcel')}`}
          </Button>
        </Box>
      }
    >
      {displayMonthlyData.length > 0 && (
        <Box sx={pageLayoutSx.monthlyRevenueGrandTotalBanner}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Typography component="h3" variant="h6" sx={{ m: 0, fontWeight: 600 }}>
              {t('monthlyRevenue.grandTotal')}
            </Typography>
            <Box sx={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <Box sx={{ textAlign: 'right' }}>
                <Typography variant="body2" color="text.secondary" component="div">
                  {grandTotalAppointments} {t('monthlyRevenue.appointments')}
                </Typography>
                <Typography component="div" sx={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  {grandTotal.toFixed(2)} €
                </Typography>
              </Box>
            </Box>
          </Box>
        </Box>
      )}

      <FeatureListPageCard
        scrollResetDeps={[searchQuery, monthFilterKey, pageSize, clampedPage]}
        toolbar={
          <Box sx={pageLayoutSx.filterControlsToolbar}>
            <Box
              sx={{
                flex: { xs: '1 1 100%', md: '1 1 0' },
                minWidth: { xs: '100%', md: 260 },
                maxWidth: { xs: '100%', md: 360 },
              }}
            >
              <SearchableSelect
                id="monthly-revenue-search"
                label={t('monthlyRevenue.searchPlaceholder')}
                placeholder={t('monthlyRevenue.searchPlaceholder')}
                searchPlaceholder={t('monthlyRevenue.searchPlaceholder')}
                value={null}
                inputValue={searchQuery}
                options={patientFilterOptions}
                onInputValueChange={setSearchQuery}
                onSearch={setSearchQuery}
                onSelect={value => {
                  const selected = patientFilterOptions.find(option => option.value === value);
                  setSearchQuery(selected?.label ?? '');
                }}
                skipBuiltInOptionFilter
                compact
              />
            </Box>
            <Box
              sx={{
                flex: { xs: '1 1 100%', md: '1 1 0' },
                minWidth: { xs: '100%', md: 220 },
                maxWidth: { xs: '100%', md: 300 },
              }}
            >
              <SearchableSelect
                id="monthly-revenue-month-filter"
                label={t('monthlyRevenue.monthFilterLabel')}
                placeholder={t('monthlyRevenue.monthSearchPlaceholder')}
                searchPlaceholder={t('monthlyRevenue.monthSearchPlaceholder')}
                value={monthFilterKey || null}
                inputValue={monthFilterInputValue}
                options={monthFilterOptions}
                onInputValueChange={query => {
                  setMonthFilterInputValue(query);
                  if (!query.trim()) {
                    setMonthFilterKey('');
                  }
                }}
                onSearch={query => {
                  if (!query.trim()) {
                    setMonthFilterKey('');
                  }
                }}
                onSelect={value => {
                  const selectedMonthKey = value == null ? '' : String(value);
                  const selected = monthFilterOptions.find(
                    option => String(option.value) === selectedMonthKey
                  );
                  setMonthFilterKey(selectedMonthKey);
                  setMonthFilterInputValue(selected?.label ?? '');
                }}
                compact
              />
            </Box>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              size="small"
              onClick={handleSelectAllMonths}
              disabled={selectedMonthKeys.size === monthlyPage.monthTotals.length}
              sx={{ minHeight: 40, px: 1.5 }}
            >
              {t('monthlyRevenue.selectAllMonths')}
            </Button>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              size="small"
              onClick={handleDeselectAllMonths}
              disabled={selectedMonthKeys.size === 0}
              sx={{ minHeight: 40, px: 1.5 }}
            >
              {t('monthlyRevenue.deselectAllMonths')}
            </Button>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              size="small"
              onClick={loadData}
              sx={{ ml: { xs: 0, md: 'auto' }, minHeight: 40, px: 1.5 }}
            >
              {t('monthlyRevenue.refresh')}
            </Button>
            <Box
              sx={{
                width: '100%',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 'var(--radius-md)',
                bgcolor: 'background.paper',
                px: 1.5,
                py: 1,
                mt: 0.25,
              }}
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('monthlyRevenue.selectedMonths')}: {selectedMonthKeys.size}/
                {monthlyPage.monthTotals.length} • {t('monthlyRevenue.totalAmount')}:{' '}
                {grandTotal.toFixed(2)} € • {t('monthlyRevenue.totalAppointments')}:{' '}
                {grandTotalAppointments}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}
              >
                {t('monthlyRevenue.selectionHint')}
              </Typography>
            </Box>
          </Box>
        }
        footer={
          <>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ lineHeight: 1.4, pr: { xs: 0, sm: 0.5 } }}
            >
              page {clampedPage + 1}/{totalPages}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
              <TextField
                id="monthly-revenue-page-size"
                select
                label={t('invoices.rowsPerPageShort')}
                size="small"
                variant="outlined"
                value={String(pageSize)}
                onChange={event => setPageSize(Number(event.target.value))}
                margin="none"
                SelectProps={{ inputProps: { 'aria-label': t('invoices.rowsPerPage') } }}
                InputLabelProps={{
                  shrink: true,
                  title: t('invoices.rowsPerPage'),
                  sx: { fontSize: '0.75rem' },
                }}
                sx={{
                  width: MONTHLY_REVENUE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  minWidth: MONTHLY_REVENUE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  maxWidth: MONTHLY_REVENUE_FOOTER_PAGE_SIZE_WIDTH_PX,
                  flexShrink: 0,
                  '& .MuiOutlinedInput-root': {
                    height: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
                    minHeight: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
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
                  height: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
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
                  height: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: MONTHLY_REVENUE_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
              >
                {t('invoices.paginationNext')}
              </Button>
            </Box>
          </>
        }
      >
        {displayMonthlyData.length === 0 ? (
          <EmptyState description={t('monthlyRevenue.noData')} />
        ) : (
          <>
            {visibleMonthlyData.map(month => {
              const isMonthSelected = selectedMonthKeys.has(month.monthKey);
              return (
                <Box key={month.monthKey} sx={pageLayoutSx.invoiceItem}>
                  <Box
                    sx={[pageLayoutSx.invoiceHeader, { cursor: 'pointer' }]}
                    onClick={() => handleToggleMonth(month.monthKey)}
                  >
                    <Box
                      sx={[
                        pageLayoutSx.invoiceInfo,
                        { display: 'flex', flex: '0 1 auto', alignItems: 'center', gap: 1.5 },
                      ]}
                    >
                      <Checkbox
                        checked={isMonthSelected}
                        onChange={() => handleToggleMonth(month.monthKey)}
                        onClick={e => e.stopPropagation()}
                        inputProps={{ 'aria-label': month.monthLabel }}
                        sx={{ p: 0.5 }}
                      />
                      <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center' }}>
                        <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                          {month.monthLabel}
                        </Typography>
                        <Typography
                          component="p"
                          sx={{ ml: 2 }}
                          variant="body2"
                          color="text.secondary"
                        >
                          {month.patients.length} {t('monthlyRevenue.patients')} •{' '}
                          {month.totalAppointments} {t('monthlyRevenue.appointments')}
                        </Typography>
                      </Box>
                    </Box>
                    <Box
                      sx={[
                        pageLayoutSx.invoiceAmount,
                        {
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-end',
                          gap: 1,
                        },
                      ]}
                    >
                      {month.totalPastAmount !== undefined ? (
                        <Box sx={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" component="div">
                            {t('monthlyRevenue.actualAmount')}:{' '}
                            <Box component="span" sx={{ color: 'success.main', fontWeight: 700 }}>
                              {month.totalPastAmount.toFixed(2)} €
                            </Box>
                          </Typography>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            component="div"
                            sx={{ mt: 0.25 }}
                          >
                            {t('monthlyRevenue.forecast')}:{' '}
                            <Box
                              component="span"
                              sx={{ color: 'warning.main', fontWeight: 600, fontSize: '0.85rem' }}
                            >
                              {month.total.toFixed(2)} €
                            </Box>
                          </Typography>
                        </Box>
                      ) : (
                        <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                          {month.total.toFixed(2)} €
                        </Typography>
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
                    <Box sx={{ display: 'grid', gap: 0 }}>
                      {month.patients.map((patient, idx) => (
                        <MonthlyRevenuePatientRow
                          key={patient.patientId ?? `${month.monthKey}-${idx}`}
                          patient={patient}
                          onOpenPatient={handleOpenPatientDetail}
                          appointmentsLabel={appointmentsLabel}
                        />
                      ))}
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </>
        )}
      </FeatureListPageCard>

      <PatientDetailModal
        patientId={detailPatientId}
        isOpen={detailPatientId != null}
        onClose={() => setDetailPatientId(null)}
        onOpenFullProfile={onViewPatient}
      />
    </FeaturePageLayout>
  );
};

export default MonthlyRevenueView;
