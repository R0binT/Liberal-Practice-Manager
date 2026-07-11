import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deletePatient, listPatientsPage } from '@/application-client/patients-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { useAppShell } from '@/contexts/AppShellContext';
import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import type { PatientListPageResult, PatientListSortBy } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { ConfirmDialog, EmptyState, SearchableSelect } from './shared';

/** Shared height for footer select (with notched label) and Prev/Next buttons. */
const PATIENTS_FOOTER_CONTROL_HEIGHT_PX = 36;
/** Match Prev/Next `minWidth`; fits "100" + chevron in the select. */
const PATIENTS_FOOTER_PAGE_SIZE_WIDTH_PX = 72;
const MAX_PATIENT_SELECT_OPTIONS = 10;

interface PatientsViewProps {
  onRefresh: () => void;
  onNewPatient: () => void;
  onViewPatient: (id: number) => void;
  onEditPatient: (id: number) => void;
}

const PatientsView: React.FC<PatientsViewProps> = ({
  onRefresh,
  onNewPatient,
  onViewPatient,
  onEditPatient,
}) => {
  const { t } = useTranslation();
  const { showError, showSuccess } = useNotificationContext();
  const { patientsListRefreshKey } = useAppShell();
  const showErrorRef = useRef(showError);
  showErrorRef.current = showError;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<PatientListSortBy>('lastname-desc');
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; patientId: number } | null>(
    null
  );
  const [selectedPatientIds, setSelectedPatientIds] = useState<ReadonlySet<number>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [isBulkDeleteLoading, setIsBulkDeleteLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [patientsPage, setPatientsPage] = useState<PatientListPageResult>({
    patients: [],
    totalCount: 0,
  });

  const loadPatientsPage = React.useCallback(async () => {
    try {
      const page = await listPatientsPage({
        searchQuery,
        sortBy,
        page: currentPage,
        pageSize,
      });
      setPatientsPage(page);
    } catch (error) {
      console.error('Error loading patients:', error);
      showErrorRef.current(t('patients.loadError'));
    }
  }, [currentPage, pageSize, searchQuery, sortBy, t]);

  useEffect(() => {
    void loadPatientsPage();
  }, [loadPatientsPage, patientsListRefreshKey]);

  const patientSearchOptions = React.useMemo(
    () =>
      patientsPage.patients.slice(0, MAX_PATIENT_SELECT_OPTIONS).map(patient => ({
        value: patient.id ?? `${patient.firstName}-${patient.lastName}`,
        label: `${patient.firstName} ${patient.lastName}`.trim(),
      })),
    [patientsPage.patients]
  );

  const totalPages = Math.max(1, Math.ceil(patientsPage.totalCount / pageSize));
  const clampedPage = Math.min(currentPage, totalPages - 1);

  useEffect(() => {
    setCurrentPage(0);
  }, [searchQuery, sortBy, pageSize]);

  useEffect(() => {
    if (currentPage !== clampedPage) {
      setCurrentPage(clampedPage);
    }
  }, [currentPage, clampedPage]);

  const paginatedPatients = patientsPage.patients;

  const pagePatientIds = useMemo(
    () =>
      paginatedPatients
        .map(patient => patient.id)
        .filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
    [paginatedPatients]
  );

  const isAllOnPageSelected =
    pagePatientIds.length > 0 && pagePatientIds.every(id => selectedPatientIds.has(id));

  const isSomeOnPageSelected =
    pagePatientIds.some(id => selectedPatientIds.has(id)) && !isAllOnPageSelected;

  const handleTogglePatientSelection = (patientId: number) => {
    setSelectedPatientIds(prev => {
      const next = new Set(prev);
      if (next.has(patientId)) {
        next.delete(patientId);
      } else {
        next.add(patientId);
      }
      return next;
    });
  };

  const handleToggleSelectAllOnPage = (checked: boolean) => {
    setSelectedPatientIds(prev => {
      const next = new Set(prev);
      if (checked) {
        pagePatientIds.forEach(id => next.add(id));
      } else {
        pagePatientIds.forEach(id => next.delete(id));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedPatientIds(new Set());
  };

  const handleDelete = (id: number) => {
    setConfirmDelete({ isOpen: true, patientId: id });
  };

  const confirmDeletePatient = async () => {
    if (!confirmDelete) return;
    try {
      await deletePatient(confirmDelete.patientId);
      setSelectedPatientIds(prev => {
        const next = new Set(prev);
        next.delete(confirmDelete.patientId);
        return next;
      });
      await onRefresh();
      await loadPatientsPage();
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting patient:', error);
      showError(t('patients.deleteError'));
      setConfirmDelete(null);
    }
  };

  const confirmBulkDeletePatients = async () => {
    const idsToDelete = Array.from(selectedPatientIds);
    if (idsToDelete.length === 0) {
      setConfirmBulkDelete(false);
      return;
    }

    setIsBulkDeleteLoading(true);
    const failedIds: number[] = [];
    try {
      for (const patientId of idsToDelete) {
        try {
          const deleted = await deletePatient(patientId);
          if (deleted !== true) {
            failedIds.push(patientId);
          }
        } catch {
          failedIds.push(patientId);
        }
      }

      if (failedIds.length > 0) {
        showError(t('patients.bulkDeleteError', { count: failedIds.length }));
        setSelectedPatientIds(new Set(failedIds));
      } else {
        showSuccess(t('patients.bulkDeleteSuccess', { count: idsToDelete.length }));
        setSelectedPatientIds(new Set());
      }

      await onRefresh();
      await loadPatientsPage();
      setConfirmBulkDelete(false);
    } catch (error) {
      console.error('Error bulk deleting patients:', error);
      showError(t('patients.deleteError'));
      setConfirmBulkDelete(false);
    } finally {
      setIsBulkDeleteLoading(false);
    }
  };

  const listBody =
    patientsPage.totalCount === 0 && searchQuery.trim().length === 0 ? (
      <EmptyState description={t('patients.noPatients')} />
    ) : patientsPage.totalCount === 0 ? (
      <EmptyState description={t('patients.noPatientsFound', { query: searchQuery })} />
    ) : (
      paginatedPatients.map((patient, index) => {
        const isSelected = patient.id != null && selectedPatientIds.has(patient.id);
        const rowKey =
          patient.id != null
            ? `patient-${patient.id}`
            : `patient-row-${patient.firstName}-${patient.lastName}-${index}`;
        return (
          <Box
            key={rowKey}
            data-testid={patient.id != null ? `patient-row-${patient.id}` : undefined}
            sx={[layoutSx.patientItem, isSelected ? layoutSx.patientItemSelected : null]}
            onClick={() => patient.id && onViewPatient(patient.id)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                patient.id && onViewPatient(patient.id);
              }
            }}
            role="button"
            tabIndex={0}
          >
            <Checkbox
              checked={isSelected}
              indeterminate={false}
              onChange={() => patient.id && handleTogglePatientSelection(patient.id)}
              onClick={e => e.stopPropagation()}
              inputProps={{
                'aria-label': `${patient.firstName} ${patient.lastName}`,
              }}
              sx={{ alignSelf: 'flex-start', flexShrink: 0 }}
            />
            <Box sx={{ minWidth: 0, flex: 1, maxWidth: { xs: '100%', md: 'auto' } }}>
              <Typography component="h3" sx={layoutSx.patientInfoH3}>
                {patient.firstName} {patient.lastName}
              </Typography>
              <Typography component="p" sx={layoutSx.patientInfoP}>
                {patient.phone ? `Tél: ${patient.phone}` : ''}
                {patient.email ? ` | Email: ${patient.email}` : ''}
                {patient.city ? ` | ${patient.city}` : ''}
              </Typography>
            </Box>
            <Box sx={layoutSx.patientActions} onClick={e => e.stopPropagation()}>
              <Button
                type="button"
                variant="contained"
                color="primary"
                size="small"
                onClick={() => patient.id && onViewPatient(patient.id)}
              >
                {t('patients.manage')}
              </Button>
              <Button
                type="button"
                variant="contained"
                color="primary"
                size="small"
                onClick={() => patient.id && onEditPatient(patient.id)}
              >
                {t('common.edit')}
              </Button>
              <Button
                type="button"
                variant="contained"
                color="error"
                size="small"
                onClick={() => patient.id && handleDelete(patient.id)}
              >
                {t('common.delete')}
              </Button>
            </Box>
          </Box>
        );
      })
    );

  return (
    <FeaturePageLayout
      actions={
        <Button type="button" variant="contained" color="primary" onClick={onNewPatient}>
          + {t('patients.newPatient')}
        </Button>
      }
    >
      <FeatureListPageCard
        dataTestId="patients-page"
        scrollResetDeps={[searchQuery, sortBy, pageSize]}
        toolbar={
          <>
            <Box sx={pageLayoutSx.filterControlsToolbar}>
              <Box
                sx={{
                  flex: { xs: '1 1 100%', sm: '2 1 240px' },
                  minWidth: { xs: '100%', sm: 240 },
                }}
              >
                <SearchableSelect
                  id="patient-search"
                  label={t('patients.search')}
                  placeholder={t('patients.searchPlaceholder')}
                  searchPlaceholder={t('patients.searchPlaceholder')}
                  value={null}
                  inputValue={searchQuery}
                  options={patientSearchOptions}
                  onInputValueChange={setSearchQuery}
                  onSearch={setSearchQuery}
                  onSelect={value => {
                    const selected = patientSearchOptions.find(option => option.value === value);
                    setSearchQuery(selected?.label ?? '');
                  }}
                  skipBuiltInOptionFilter
                  compact
                />
              </Box>
              <TextField
                id="patient-sort"
                label={t('patients.sortBy')}
                select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as typeof sortBy)}
                fullWidth
                size="small"
                variant="outlined"
                margin="none"
                sx={{
                  flex: { xs: '1 1 100%', sm: '1 1 200px' },
                  minWidth: { xs: '100%', sm: 200 },
                  '& .MuiOutlinedInput-root': {
                    minHeight: { xs: 34, md: 40 },
                  },
                  '& .MuiSelect-select': {
                    py: { xs: 0.75, md: 1 },
                    fontSize: { xs: '0.8125rem', md: '0.875rem' },
                  },
                }}
              >
                <MenuItem value="lastname-desc">{t('patients.sortLastNameDesc')}</MenuItem>
                <MenuItem value="lastname-asc">{t('patients.sortLastNameAsc')}</MenuItem>
                <MenuItem value="firstname-desc">{t('patients.sortFirstNameDesc')}</MenuItem>
                <MenuItem value="firstname-asc">{t('patients.sortFirstNameAsc')}</MenuItem>
                <MenuItem value="date-desc">{t('patients.sortDateDesc')}</MenuItem>
                <MenuItem value="date-asc">{t('patients.sortDateAsc')}</MenuItem>
              </TextField>
            </Box>
            {searchQuery ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                {patientsPage.totalCount} {t('patients.found')}
              </Typography>
            ) : null}
            {patientsPage.totalCount > 0 ? (
              <Box
                sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}
              >
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={isAllOnPageSelected}
                      indeterminate={isSomeOnPageSelected}
                      onChange={e => handleToggleSelectAllOnPage(e.target.checked)}
                    />
                  }
                  label={
                    <Typography component="span" sx={{ fontWeight: 600 }}>
                      {t('patients.selectAllOnPage', { count: pagePatientIds.length })}
                    </Typography>
                  }
                  sx={{ m: 0 }}
                />
                {selectedPatientIds.size > 0 ? (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      {t('patients.selectedCount', { count: selectedPatientIds.size })}
                    </Typography>
                    <Button
                      type="button"
                      variant="outlined"
                      color="secondary"
                      size="small"
                      onClick={handleClearSelection}
                    >
                      {t('patients.clearSelection')}
                    </Button>
                    <Button
                      type="button"
                      variant="contained"
                      color="error"
                      size="small"
                      onClick={() => setConfirmBulkDelete(true)}
                      disabled={isBulkDeleteLoading}
                    >
                      {t('patients.bulkDelete', { count: selectedPatientIds.size })}
                    </Button>
                  </>
                ) : null}
              </Box>
            ) : null}
          </>
        }
        footer={
          <>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ lineHeight: 1.4, pr: { xs: 0, sm: 0.5 } }}
            >
              {t('patients.paginationSummary', {
                total: patientsPage.totalCount,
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
                id="patient-page-size"
                select
                label={t('patients.rowsPerPageShort')}
                size="small"
                variant="outlined"
                value={String(pageSize)}
                onChange={event => setPageSize(Number(event.target.value))}
                margin="none"
                SelectProps={{
                  inputProps: {
                    'aria-label': t('patients.rowsPerPage'),
                  },
                }}
                InputLabelProps={{
                  shrink: true,
                  title: t('patients.rowsPerPage'),
                  sx: { fontSize: '0.75rem' },
                }}
                sx={{
                  width: PATIENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                  minWidth: PATIENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                  maxWidth: PATIENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                  flexShrink: 0,
                  '& .MuiOutlinedInput-root': {
                    height: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
                    minHeight: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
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
                  height: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('patients.paginationPrev')}
              >
                {t('patients.paginationPrev')}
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
                  height: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
                  minHeight: PATIENTS_FOOTER_CONTROL_HEIGHT_PX,
                  px: 1,
                  py: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1,
                  boxSizing: 'border-box',
                }}
                aria-label={t('patients.paginationNext')}
              >
                {t('patients.paginationNext')}
              </Button>
            </Box>
          </>
        }
      >
        {listBody}
      </FeatureListPageCard>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title={t('patients.deleteTitle')}
        message={t('patients.deleteMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={confirmDeletePatient}
        onCancel={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        isOpen={confirmBulkDelete}
        title={t('patients.bulkDeleteTitle')}
        message={t('patients.bulkDeleteMessage', { count: selectedPatientIds.size })}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={() => void confirmBulkDeletePatients()}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </FeaturePageLayout>
  );
};

export default PatientsView;
