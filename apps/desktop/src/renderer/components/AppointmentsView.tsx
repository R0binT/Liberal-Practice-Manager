import ClearIcon from '@mui/icons-material/Clear';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { TFunction } from 'i18next';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  createBillingSession,
  deleteBillingSession,
  listBillingSessionsPage,
} from '@/application-client/billing-client';
import { listPatientsPage } from '@/application-client/patients-client';
import { FeatureListPageCard } from '@/components/layout/FeatureListPageCard';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, BillingSessionListPageResult, Patient } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { useAppShell } from '../contexts/AppShellContext';
import { useNotificationContext } from '../contexts/NotificationContext';

import CalendarView from './CalendarView';
import CreateAppointmentModal from './CreateAppointmentModal';
import EditAppointmentModal from './EditAppointmentModal';
import {
  Badge,
  ConfirmDialog,
  DatePicker,
  EmptyState,
  SearchableSelect,
  ToolbarFilterFieldHeading,
} from './shared';

const APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX = 36;
const APPOINTMENTS_FOOTER_PAGE_SIZE_WIDTH_PX = 72;
/** Single bounded fetch for calendar grid (persistence caps page size at 100). */
const CALENDAR_APPOINTMENTS_PAGE_SIZE = 100;
/** Server-backed suggestion page for the appointments patient filter (not a full directory load). */
const PATIENT_FILTER_SUGGEST_PAGE_SIZE = 100;
const CREATE_APPOINTMENT_MODAL_PATIENT_PAGE_SIZE = 100;
const PATIENT_FILTER_SEARCH_DEBOUNCE_MS = 350;

const formatDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

type AppointmentFilterToolbarProps = {
  readonly t: TFunction;
  readonly patientSearch: string;
  readonly patientOptions: { value: string | number; label: string }[];
  readonly onPatientSearchChange: (value: string) => void;
  readonly filterDateStart: string;
  readonly onFilterDateStartChange: (value: string) => void;
  readonly filterDateEnd: string;
  readonly onFilterDateEndChange: (value: string) => void;
  readonly onReload: () => void;
  /** Distinct `id` / `hintId` roots when both toolbars could exist in accessibility trees. */
  readonly fieldIdPrefix: 'appointments-list' | 'appointments-calendar';
  readonly onPatientFilterOpen: () => void;
  readonly onPatientFilterClose: () => void;
};

const AppointmentFilterToolbar: React.FC<AppointmentFilterToolbarProps> = ({
  t,
  patientSearch,
  patientOptions,
  onPatientSearchChange,
  filterDateStart,
  onFilterDateStartChange,
  filterDateEnd,
  onFilterDateEndChange,
  onReload,
  fieldIdPrefix,
  onPatientFilterOpen,
  onPatientFilterClose,
}) => {
  const patientHintId = `${fieldIdPrefix}-patient-hint`;
  const dateFromHintId = `${fieldIdPrefix}-date-from-hint`;
  const dateToHintId = `${fieldIdPrefix}-date-to-hint`;
  return (
    <Box sx={pageLayoutSx.appointmentsFilterToolbar}>
      <Stack
        spacing={{ xs: 0.5, md: 0.75 }}
        sx={{
          flex: { xs: '1 1 100%', md: '1 1 0' },
          minWidth: { xs: '100%', md: 200 },
          maxWidth: { xs: '100%', md: 320 },
        }}
      >
        <ToolbarFilterFieldHeading
          htmlFor={`${fieldIdPrefix}-patient-search`}
          label={t('appointments.filterBarPatientHeading')}
          hintId={patientHintId}
          hintText={t('appointments.filterBarPatientHint')}
          hintTriggerAria={t('appointments.filterBarHintTriggerAria')}
        />
        <SearchableSelect
          id={`${fieldIdPrefix}-patient-search`}
          label={t('appointments.filterBarPatientHeading')}
          placeholder={t('appointments.searchPatientPlaceholder')}
          searchPlaceholder={t('appointments.searchPatientPlaceholder')}
          value={null}
          inputValue={patientSearch}
          options={patientOptions}
          onInputValueChange={onPatientSearchChange}
          onSearch={onPatientSearchChange}
          onSelect={value => {
            const selected = patientOptions.find(option => option.value === value);
            onPatientSearchChange(selected?.label ?? '');
          }}
          skipBuiltInOptionFilter
          openOnFocus
          onOpen={onPatientFilterOpen}
          onClose={onPatientFilterClose}
          compact
        />
      </Stack>
      <Stack
        spacing={{ xs: 0.5, md: 0.75 }}
        sx={{
          flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 188px' },
          minWidth: { xs: 'min(100%, 168px)', sm: 176 },
          maxWidth: { sm: 220 },
        }}
      >
        <ToolbarFilterFieldHeading
          htmlFor={`${fieldIdPrefix}-date-from`}
          label={t('appointments.filterBarFromHeading')}
          hintId={dateFromHintId}
          hintText={t('appointments.filterBarAppointmentFromHint')}
          hintTriggerAria={t('appointments.filterBarHintTriggerAria')}
        />
        <DatePicker
          id={`${fieldIdPrefix}-date-from`}
          name={`${fieldIdPrefix}-date-from`}
          label={t('appointments.filterBarAppointmentFromLabel')}
          ariaLabel={t('appointments.filterBarAppointmentFromLabel')}
          placeholder={t('common.dateInputPlaceholder')}
          value={filterDateStart}
          onChange={e => onFilterDateStartChange(e.target.value)}
          fullWidth
          hiddenLabel
          sx={{ width: '100%' }}
          InputProps={{
            inputProps: { 'aria-describedby': dateFromHintId },
            endAdornment: filterDateStart ? (
              <InputAdornment position="end">
                <IconButton
                  edge="end"
                  size="small"
                  aria-label={t('appointments.clearAppointmentFrom')}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => onFilterDateStartChange('')}
                >
                  <ClearIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
      </Stack>
      <Stack
        spacing={{ xs: 0.5, md: 0.75 }}
        sx={{
          flex: { xs: '1 1 calc(50% - 8px)', sm: '0 0 188px' },
          minWidth: { xs: 'min(100%, 168px)', sm: 176 },
          maxWidth: { sm: 220 },
        }}
      >
        <ToolbarFilterFieldHeading
          htmlFor={`${fieldIdPrefix}-date-to`}
          label={t('appointments.filterBarToHeading')}
          hintId={dateToHintId}
          hintText={t('appointments.filterBarAppointmentToHint')}
          hintTriggerAria={t('appointments.filterBarHintTriggerAria')}
        />
        <DatePicker
          id={`${fieldIdPrefix}-date-to`}
          name={`${fieldIdPrefix}-date-to`}
          label={t('appointments.filterBarAppointmentToLabel')}
          ariaLabel={t('appointments.filterBarAppointmentToLabel')}
          placeholder={t('common.dateInputPlaceholder')}
          value={filterDateEnd}
          onChange={e => onFilterDateEndChange(e.target.value)}
          fullWidth
          hiddenLabel
          sx={{ width: '100%' }}
          InputProps={{
            inputProps: { 'aria-describedby': dateToHintId },
            endAdornment: filterDateEnd ? (
              <InputAdornment position="end">
                <IconButton
                  edge="end"
                  size="small"
                  aria-label={t('appointments.clearAppointmentTo')}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => onFilterDateEndChange('')}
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
        onClick={() => void onReload()}
        sx={{
          flex: { xs: '1 1 auto', sm: '0 0 auto' },
          height: 40,
          minWidth: 100,
          ml: { xs: 0, md: 'auto' },
          px: { xs: 1.25, md: 1.5 },
        }}
      >
        {t('common.reload')}
      </Button>
    </Box>
  );
};

const AppointmentsView: React.FC = () => {
  const { t } = useTranslation();
  const { navigateToPatientDetail } = useAppShell();
  const theme = useTheme();
  const isMobileViewport = useMediaQuery(theme.breakpoints.down('md'));
  const { showSuccess, showError } = useNotificationContext();
  const [appointmentsPage, setAppointmentsPage] = useState<BillingSessionListPageResult>({
    sessions: [],
    totalCount: 0,
  });
  const [calendarAppointments, setCalendarAppointments] = useState<
    (BillingSession & { patient: Patient })[]
  >([]);
  const [calendarResultsTruncated, setCalendarResultsTruncated] = useState(false);
  const [calendarTotalMatching, setCalendarTotalMatching] = useState(0);
  const [patientFilterSuggestions, setPatientFilterSuggestions] = useState<Patient[]>([]);
  const [createModalPatients, setCreateModalPatients] = useState<Patient[]>([]);
  const [patientFilterPickerOpen, setPatientFilterPickerOpen] = useState(false);
  const patientFilterPickerOpenRef = useRef(false);
  const [debouncedPatientFilterSearch, setDebouncedPatientFilterSearch] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [filterDateStart, setFilterDateStart] = useState('');
  const [filterDateEnd, setFilterDateEnd] = useState('');
  const [editingAppointment, setEditingAppointment] = useState<
    (BillingSession & { patient?: Patient }) | null
  >(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    appointmentId: number;
  } | null>(null);
  const [selectedAppointmentIds, setSelectedAppointmentIds] = useState<ReadonlySet<number>>(
    new Set()
  );
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [isBulkDeleteLoading, setIsBulkDeleteLoading] = useState(false);

  const loadCalendarAppointments = async () => {
    try {
      const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
      const monthEnd = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
      const monthStartKey = formatDateKey(monthStart);
      const monthEndKey = formatDateKey(monthEnd);
      const sortedMonthStartWithFilter = [monthStartKey, filterDateStart].sort();
      const effectiveDateFrom =
        filterDateStart.trim().length > 0
          ? (sortedMonthStartWithFilter[sortedMonthStartWithFilter.length - 1] ?? monthStartKey)
          : monthStartKey;
      const effectiveDateTo =
        filterDateEnd.trim().length > 0
          ? ([monthEndKey, filterDateEnd].sort()[0] ?? monthEndKey)
          : monthEndKey;
      if (effectiveDateFrom > effectiveDateTo) {
        setCalendarAppointments([]);
        setCalendarResultsTruncated(false);
        setCalendarTotalMatching(0);
        return;
      }
      const pageResult = await listBillingSessionsPage({
        patientNameQuery: patientSearch,
        dateFrom: effectiveDateFrom,
        dateTo: effectiveDateTo,
        page: 0,
        pageSize: CALENDAR_APPOINTMENTS_PAGE_SIZE,
      });
      setCalendarAppointments(pageResult.sessions);
      setCalendarTotalMatching(pageResult.totalCount);
      setCalendarResultsTruncated(pageResult.totalCount > pageResult.sessions.length);
    } catch (error) {
      console.error('Error loading appointments:', error);
      showError(t('appointments.loadError'));
    }
  };

  const loadAppointmentsPage = async () => {
    try {
      const page = await listBillingSessionsPage({
        patientNameQuery: patientSearch,
        dateFrom: filterDateStart,
        dateTo: filterDateEnd,
        page: currentPage,
        pageSize,
      });
      setAppointmentsPage(page);
    } catch (error) {
      console.error('Error loading appointments page:', error);
      showError(t('appointments.loadError'));
    }
  };

  const refreshAppointmentsData = async (): Promise<void> => {
    if (viewMode === 'calendar') {
      await Promise.all([loadCalendarAppointments(), loadAppointmentsPage()]);
      return;
    }
    await loadAppointmentsPage();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedPatientFilterSearch(patientSearch.trim());
    }, PATIENT_FILTER_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [patientSearch]);

  const loadPatientFilterSuggestions = useCallback(async (searchQuery: string): Promise<void> => {
    try {
      const pageResult = await listPatientsPage({
        searchQuery,
        sortBy: 'lastname-asc',
        page: 0,
        pageSize: PATIENT_FILTER_SUGGEST_PAGE_SIZE,
      });
      if (!patientFilterPickerOpenRef.current) {
        return;
      }
      setPatientFilterSuggestions(pageResult.patients);
    } catch (error) {
      console.error('Error loading patient filter suggestions:', error);
    }
  }, []);

  useEffect(() => {
    if (!patientFilterPickerOpen) {
      return;
    }
    void loadPatientFilterSuggestions(debouncedPatientFilterSearch);
  }, [patientFilterPickerOpen, debouncedPatientFilterSearch, loadPatientFilterSuggestions]);

  const handlePatientFilterOpen = useCallback((): void => {
    patientFilterPickerOpenRef.current = true;
    setPatientFilterPickerOpen(true);
    void loadPatientFilterSuggestions(patientSearch.trim());
  }, [patientSearch, loadPatientFilterSuggestions]);

  const handlePatientFilterClose = useCallback((): void => {
    patientFilterPickerOpenRef.current = false;
    setPatientFilterPickerOpen(false);
    setPatientFilterSuggestions([]);
  }, []);

  useEffect(() => {
    if (!showCreateModal) {
      setCreateModalPatients([]);
      return;
    }
    let cancelled = false;
    const loadCreateModalPatients = async (): Promise<void> => {
      try {
        const pageResult = await listPatientsPage({
          searchQuery: '',
          sortBy: 'lastname-asc',
          page: 0,
          pageSize: CREATE_APPOINTMENT_MODAL_PATIENT_PAGE_SIZE,
        });
        if (!cancelled) {
          setCreateModalPatients(pageResult.patients);
        }
      } catch (error) {
        console.error('Error loading patients for create appointment:', error);
        if (!cancelled) {
          setCreateModalPatients([]);
          showError(t('patients.loadError'));
        }
      }
    };
    void loadCreateModalPatients();
    return () => {
      cancelled = true;
    };
  }, [showCreateModal, showError, t]);

  useEffect(() => {
    if (viewMode !== 'calendar') {
      return;
    }
    void loadCalendarAppointments();
  }, [viewMode, calendarMonth, patientSearch, filterDateStart, filterDateEnd]);

  useEffect(() => {
    if (viewMode !== 'list') {
      return;
    }
    void loadAppointmentsPage();
  }, [viewMode, patientSearch, filterDateStart, filterDateEnd, currentPage, pageSize]);

  const handleDelete = (id: number) => {
    setConfirmDelete({ isOpen: true, appointmentId: id });
  };

  const confirmDeleteAppointment = async () => {
    if (!confirmDelete) return;
    try {
      await deleteBillingSession(confirmDelete.appointmentId);
      setSelectedAppointmentIds(prev => {
        const next = new Set(prev);
        next.delete(confirmDelete.appointmentId);
        return next;
      });
      await refreshAppointmentsData();
      showSuccess(t('appointments.deleteSuccess'));
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting appointment:', error);
      showError(t('appointments.deleteError'));
      setConfirmDelete(null);
    }
  };

  const confirmBulkDeleteAppointments = async () => {
    const idsToDelete = Array.from(selectedAppointmentIds);
    if (idsToDelete.length === 0) {
      setConfirmBulkDelete(false);
      return;
    }

    setIsBulkDeleteLoading(true);
    const failedIds: number[] = [];
    try {
      for (const appointmentId of idsToDelete) {
        try {
          const deleted = await deleteBillingSession(appointmentId);
          if (deleted !== true) {
            failedIds.push(appointmentId);
          }
        } catch {
          failedIds.push(appointmentId);
        }
      }

      if (failedIds.length > 0) {
        showError(t('appointments.bulkDeleteError', { count: failedIds.length }));
        setSelectedAppointmentIds(new Set(failedIds));
      } else {
        setSelectedAppointmentIds(new Set());
        showSuccess(t('appointments.bulkDeleteSuccess', { count: idsToDelete.length }));
      }

      await refreshAppointmentsData();
      setConfirmBulkDelete(false);
    } catch (error) {
      console.error('Error bulk deleting appointments:', error);
      showError(t('appointments.deleteError'));
      setConfirmBulkDelete(false);
    } finally {
      setIsBulkDeleteLoading(false);
    }
  };

  const handleEdit = (appointment: BillingSession & { patient?: Patient }) => {
    setEditingAppointment(appointment);
  };

  const handleAppointmentUpdated = async (_updatedAppointment: BillingSession) => {
    await refreshAppointmentsData();
    setEditingAppointment(null);
  };

  const handleCreateAppointment = async (
    appointmentData: Omit<BillingSession, 'id' | 'createdAt'>
  ) => {
    try {
      await createBillingSession(appointmentData);
      await refreshAppointmentsData();
      setShowCreateModal(false);
      showSuccess(t('appointments.createSuccess'));
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('appointments.createError'));
    }
  };

  const filteredAppointments = calendarAppointments;

  const patientFilterOptions = useMemo(
    () =>
      patientFilterSuggestions.map(patient => ({
        value: patient.id ?? `${patient.firstName}-${patient.lastName}`,
        label: `${patient.firstName} ${patient.lastName}`.trim(),
      })),
    [patientFilterSuggestions]
  );

  const totalCount = appointmentsPage.totalCount;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(currentPage, totalPages - 1);

  useEffect(() => {
    if (currentPage !== clampedPage) {
      setCurrentPage(clampedPage);
    }
  }, [currentPage, clampedPage]);

  useEffect(() => {
    setCurrentPage(0);
  }, [patientSearch, filterDateStart, filterDateEnd]);
  const visibleAppointments = appointmentsPage.sessions;

  const pageAppointmentIds = useMemo(
    () =>
      visibleAppointments
        .map(appointment => appointment.id)
        .filter((id): id is number => typeof id === 'number' && Number.isFinite(id)),
    [visibleAppointments]
  );

  const isAllOnPageSelected =
    pageAppointmentIds.length > 0 && pageAppointmentIds.every(id => selectedAppointmentIds.has(id));

  const isSomeOnPageSelected =
    pageAppointmentIds.some(id => selectedAppointmentIds.has(id)) && !isAllOnPageSelected;

  const handleToggleAppointmentSelection = (appointmentId: number) => {
    setSelectedAppointmentIds(prev => {
      const next = new Set(prev);
      if (next.has(appointmentId)) {
        next.delete(appointmentId);
      } else {
        next.add(appointmentId);
      }
      return next;
    });
  };

  const handleToggleSelectAllOnPage = (checked: boolean) => {
    setSelectedAppointmentIds(prev => {
      const next = new Set(prev);
      if (checked) {
        pageAppointmentIds.forEach(id => next.add(id));
      } else {
        pageAppointmentIds.forEach(id => next.delete(id));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedAppointmentIds(new Set());
  };

  const hasActiveFilters =
    patientSearch.trim().length > 0 ||
    filterDateStart.trim().length > 0 ||
    filterDateEnd.trim().length > 0;

  const filterToolbarProps: Omit<AppointmentFilterToolbarProps, 'fieldIdPrefix'> = {
    t,
    patientSearch,
    patientOptions: patientFilterOptions,
    onPatientSearchChange: setPatientSearch,
    filterDateStart,
    onFilterDateStartChange: setFilterDateStart,
    filterDateEnd,
    onFilterDateEndChange: setFilterDateEnd,
    onReload: () => {
      if (viewMode === 'calendar') {
        void loadCalendarAppointments();
      } else {
        void loadAppointmentsPage();
      }
    },
    onPatientFilterOpen: handlePatientFilterOpen,
    onPatientFilterClose: handlePatientFilterClose,
  };

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignSelf: 'stretch',
      }}
    >
      <FeaturePageLayout
        actions={
          <Button
            type="button"
            variant="contained"
            color="primary"
            onClick={() => setShowCreateModal(true)}
          >
            + {t('appointments.newAppointment')}
          </Button>
        }
      >
        <Box
          sx={[
            pageLayoutSx.appointmentsLayout,
            ...(isMobileViewport && viewMode === 'calendar'
              ? [
                  {
                    flex: '0 0 auto',
                    minHeight: 'auto',
                    overflowY: 'visible',
                  },
                ]
              : []),
          ]}
        >
          <Box sx={pageLayoutSx.appointmentsViewControls}>
            <Box sx={[pageLayoutSx.contentSurface, pageLayoutSx.viewModeSelector]}>
              <Typography component="label" sx={pageLayoutSx.viewModeLabel}>
                {t('appointments.view')}:
              </Typography>
              <Box sx={pageLayoutSx.viewModeButtons}>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'list' ? 'contained' : 'outlined'}
                  color={viewMode === 'list' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('list')}
                >
                  {t('appointments.list')}
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant={viewMode === 'calendar' ? 'contained' : 'outlined'}
                  color={viewMode === 'calendar' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('calendar')}
                >
                  {t('appointments.calendar')}
                </Button>
              </Box>
            </Box>
          </Box>

          <Box
            sx={[
              pageLayoutSx.appointmentsContent,
              ...(isMobileViewport && viewMode === 'calendar'
                ? [
                    {
                      flex: '0 0 auto',
                      minHeight: 'auto',
                      overflowY: 'visible',
                    },
                  ]
                : []),
            ]}
          >
            {viewMode === 'list' ? (
              <FeatureListPageCard
                scrollResetDeps={[
                  patientSearch,
                  filterDateStart,
                  filterDateEnd,
                  pageSize,
                  clampedPage,
                ]}
                cardSx={{ flex: 1, minHeight: 0, mb: 0 }}
                toolbar={
                  <>
                    <AppointmentFilterToolbar
                      {...filterToolbarProps}
                      fieldIdPrefix="appointments-list"
                    />
                    {totalCount > 0 ? (
                      <Box
                        sx={{
                          mt: 1.5,
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: 1,
                        }}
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
                              {t('appointments.selectAllOnPage', {
                                count: pageAppointmentIds.length,
                              })}
                            </Typography>
                          }
                          sx={{ m: 0 }}
                        />
                        {selectedAppointmentIds.size > 0 ? (
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {t('appointments.selectedCount', {
                                count: selectedAppointmentIds.size,
                              })}
                            </Typography>
                            <Button
                              type="button"
                              variant="outlined"
                              color="secondary"
                              size="small"
                              onClick={handleClearSelection}
                            >
                              {t('appointments.clearSelection')}
                            </Button>
                            <Button
                              type="button"
                              variant="contained"
                              color="error"
                              size="small"
                              onClick={() => setConfirmBulkDelete(true)}
                              disabled={isBulkDeleteLoading}
                            >
                              {t('appointments.bulkDelete', { count: selectedAppointmentIds.size })}
                            </Button>
                          </>
                        ) : null}
                      </Box>
                    ) : null}
                  </>
                }
                footer={
                  totalCount > 0 ? (
                    <>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ lineHeight: 1.4, pr: { xs: 0, sm: 0.5 } }}
                      >
                        {t('appointments.paginationSummary', {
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
                          id="appointments-page-size"
                          select
                          label={t('appointments.rowsPerPageShort')}
                          size="small"
                          variant="outlined"
                          value={String(pageSize)}
                          onChange={event => setPageSize(Number(event.target.value))}
                          margin="none"
                          SelectProps={{
                            inputProps: {
                              'aria-label': t('appointments.rowsPerPage'),
                            },
                          }}
                          InputLabelProps={{
                            shrink: true,
                            title: t('appointments.rowsPerPage'),
                            sx: { fontSize: '0.75rem' },
                          }}
                          sx={{
                            width: APPOINTMENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                            minWidth: APPOINTMENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                            maxWidth: APPOINTMENTS_FOOTER_PAGE_SIZE_WIDTH_PX,
                            flexShrink: 0,
                            '& .MuiOutlinedInput-root': {
                              height: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
                              minHeight: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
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
                            height: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
                            minHeight: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
                            px: 1,
                            py: 0,
                            fontSize: '0.8125rem',
                            lineHeight: 1,
                            boxSizing: 'border-box',
                          }}
                          aria-label={t('appointments.paginationPrev')}
                        >
                          {t('appointments.paginationPrev')}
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
                            height: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
                            minHeight: APPOINTMENTS_FOOTER_CONTROL_HEIGHT_PX,
                            px: 1,
                            py: 0,
                            fontSize: '0.8125rem',
                            lineHeight: 1,
                            boxSizing: 'border-box',
                          }}
                          aria-label={t('appointments.paginationNext')}
                        >
                          {t('appointments.paginationNext')}
                        </Button>
                      </Box>
                    </>
                  ) : null
                }
              >
                {totalCount === 0 ? (
                  <EmptyState
                    description={
                      hasActiveFilters
                        ? t('appointments.noAppointmentsFiltered')
                        : t('appointments.noAppointments')
                    }
                  />
                ) : (
                  visibleAppointments.map(appointment => {
                    const date = new Date(appointment.date);
                    const formattedDate = date.toLocaleDateString('fr-FR', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const patientLabel =
                      `${appointment.patient?.firstName ?? ''} ${appointment.patient?.lastName ?? ''}`.trim();
                    const isPaid = appointment.paymentStatus === PaymentStatus.PAID;
                    const isCancelled = appointment.cancelled === true;
                    const isNoShow = appointment.noShow === true;
                    const isSelected =
                      appointment.id != null && selectedAppointmentIds.has(appointment.id);
                    const paymentMethodLabels: Record<PaymentMethod, string> = {
                      [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
                      [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
                      [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
                      [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
                      [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
                    };

                    return (
                      <Box
                        key={appointment.id}
                        sx={[
                          pageLayoutSx.invoiceItem,
                          { cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: 1 },
                          isSelected ? pageLayoutSx.appointmentCheckboxItemSelected : null,
                          ...(isCancelled ? [{ opacity: 0.85 }] : []),
                        ]}
                        onClick={() => appointment.id && handleEdit(appointment)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            appointment.id && handleEdit(appointment);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <Checkbox
                          checked={isSelected}
                          onChange={() =>
                            appointment.id && handleToggleAppointmentSelection(appointment.id)
                          }
                          onClick={e => e.stopPropagation()}
                          inputProps={{
                            'aria-label': `${patientLabel} — ${formattedDate}`,
                          }}
                          sx={{ mt: 0.5, flexShrink: 0 }}
                        />
                        <Box sx={{ ...pageLayoutSx.invoiceHeader, flex: 1, minWidth: 0 }}>
                          <Box sx={pageLayoutSx.invoiceInfo}>
                            <Box sx={layoutSx.uiCluster}>
                              <Typography component="h3" sx={pageLayoutSx.invoiceInfoH3}>
                                {patientLabel || '—'}
                              </Typography>
                              {isCancelled && (
                                <Badge variant="cancelled">{t('appointments.cancelled')}</Badge>
                              )}
                              {isNoShow && (
                                <Badge variant="unpaid">{t('appointments.noShow')}</Badge>
                              )}
                              {!isCancelled && !isNoShow && isPaid && (
                                <Badge variant="paid">{t('invoices.paid')}</Badge>
                              )}
                              {!isCancelled && !isNoShow && isPaid && appointment.paymentMethod && (
                                <Badge variant="payment-method">
                                  {paymentMethodLabels[appointment.paymentMethod]}
                                </Badge>
                              )}
                            </Box>
                            <Typography component="p" sx={pageLayoutSx.invoiceDate}>
                              {formattedDate}
                            </Typography>
                            {appointment.notes ? (
                              <Typography component="p" sx={pageLayoutSx.invoicePeriod}>
                                {appointment.notes}
                              </Typography>
                            ) : null}
                          </Box>
                          <Box sx={pageLayoutSx.invoiceAmountColumn}>
                            <Box sx={pageLayoutSx.invoiceAmount}>
                              <Typography component="strong" sx={pageLayoutSx.invoiceAmountStrong}>
                                {appointment.price.toFixed(2)} €
                              </Typography>
                              <Typography component="p" sx={pageLayoutSx.invoiceSessions}>
                                {appointment.duration} {t('invoices.min')}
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
                                  appointment.id && handleEdit(appointment);
                                }}
                              >
                                {t('common.edit')}
                              </Button>
                              <Button
                                type="button"
                                variant="outlined"
                                color="error"
                                size="small"
                                onClick={e => {
                                  e.stopPropagation();
                                  appointment.id && handleDelete(appointment.id);
                                }}
                              >
                                {t('common.delete')}
                              </Button>
                            </Box>
                          </Box>
                        </Box>
                      </Box>
                    );
                  })
                )}
              </FeatureListPageCard>
            ) : (
              <Box
                sx={{
                  flex: isMobileViewport ? '0 0 auto' : 1,
                  minHeight: isMobileViewport ? 'auto' : 0,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: isMobileViewport ? 'visible' : 'hidden',
                }}
              >
                <Box
                  sx={[
                    pageLayoutSx.contentSurface,
                    {
                      p: 0,
                      flexShrink: 0,
                      borderBottom: 'none',
                      boxShadow: 'none',
                      borderBottomLeftRadius: 0,
                      borderBottomRightRadius: 0,
                    },
                  ]}
                >
                  <Box
                    sx={{
                      px: 'var(--card-padding, 1.5rem)',
                      pt: { xs: 1.5, md: 3 },
                      pb: { xs: 1.25, md: 2 },
                    }}
                  >
                    <AppointmentFilterToolbar
                      {...filterToolbarProps}
                      fieldIdPrefix="appointments-calendar"
                    />
                  </Box>
                </Box>
                {calendarResultsTruncated ? (
                  <Box sx={{ px: 'var(--card-padding, 1.5rem)', pb: 1, flexShrink: 0 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      component="p"
                      sx={{ m: 0 }}
                    >
                      {t('appointments.calendarPartialResults', {
                        shown: calendarAppointments.length,
                        total: calendarTotalMatching,
                      })}
                    </Typography>
                  </Box>
                ) : null}
                <Box
                  sx={{
                    flex: isMobileViewport ? '0 0 auto' : 1,
                    minHeight: isMobileViewport ? 'auto' : 0,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    overflowX: isMobileViewport ? 'visible' : 'hidden',
                    overflowY: isMobileViewport ? 'visible' : 'auto',
                  }}
                >
                  <CalendarView
                    appointments={filteredAppointments}
                    currentMonth={calendarMonth}
                    onMonthChange={setCalendarMonth}
                    onAppointmentClick={handleEdit}
                    rootSx={[
                      pageLayoutSx.calendarViewAppointments,
                      {
                        border: '1px solid',
                        borderColor: 'divider',
                        borderTop: 'none',
                        borderTopLeftRadius: 0,
                        borderTopRightRadius: 0,
                        borderBottomLeftRadius: 'var(--radius-xl)',
                        borderBottomRightRadius: 'var(--radius-xl)',
                      },
                    ]}
                    fillViewport={!isMobileViewport}
                  />
                </Box>
              </Box>
            )}
          </Box>
        </Box>
      </FeaturePageLayout>

      {showCreateModal && (
        <CreateAppointmentModal
          patients={createModalPatients}
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSave={handleCreateAppointment}
        />
      )}

      <EditAppointmentModal
        appointment={editingAppointment}
        isOpen={editingAppointment !== null}
        onClose={() => setEditingAppointment(null)}
        onSave={handleAppointmentUpdated}
        onViewPatient={navigateToPatientDetail}
      />

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title={t('appointments.deleteTitle')}
        message={t('appointments.deleteMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={confirmDeleteAppointment}
        onCancel={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        isOpen={confirmBulkDelete}
        title={t('appointments.bulkDeleteTitle')}
        message={t('appointments.bulkDeleteMessage', { count: selectedAppointmentIds.size })}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={() => void confirmBulkDeleteAppointments()}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </Box>
  );
};

export default AppointmentsView;
