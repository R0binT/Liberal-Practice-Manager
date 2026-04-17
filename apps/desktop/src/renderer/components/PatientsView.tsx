import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { deletePatient, listPatientsPage } from '@/application-client/patients-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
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
  const { showError } = useNotificationContext();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<PatientListSortBy>('lastname-desc');
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; patientId: number } | null>(
    null
  );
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
      showError(t('patients.loadError'));
    }
  }, [currentPage, pageSize, searchQuery, showError, sortBy, t]);

  useEffect(() => {
    void loadPatientsPage();
  }, [loadPatientsPage]);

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

  const handleDelete = (id: number) => {
    setConfirmDelete({ isOpen: true, patientId: id });
  };

  const confirmDeletePatient = async () => {
    if (!confirmDelete) return;
    try {
      await deletePatient(confirmDelete.patientId);
      await onRefresh();
      await loadPatientsPage();
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting patient:', error);
      showError(t('patients.deleteError'));
      setConfirmDelete(null);
    }
  };

  const listBody =
    patientsPage.totalCount === 0 && searchQuery.trim().length === 0 ? (
      <EmptyState description={t('patients.noPatients')} />
    ) : patientsPage.totalCount === 0 ? (
      <EmptyState description={t('patients.noPatientsFound', { query: searchQuery })} />
    ) : (
      paginatedPatients.map(patient => (
        <Box
          key={patient.id}
          data-testid={patient.id != null ? `patient-row-${patient.id}` : undefined}
          sx={layoutSx.patientItem}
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
      ))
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
    </FeaturePageLayout>
  );
};

export default PatientsView;
