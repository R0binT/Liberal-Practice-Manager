import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';

import type { Patient } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { ConfirmDialog, EmptyState } from './shared';

interface PatientsViewProps {
  patients: Patient[];
  onRefresh: () => void;
  onNewPatient: () => void;
  onViewPatient: (id: number) => void;
  onEditPatient: (id: number) => void;
}

const PatientsView: React.FC<PatientsViewProps> = ({
  patients,
  onRefresh,
  onNewPatient,
  onViewPatient,
  onEditPatient,
}) => {
  const { t } = useTranslation();
  const { showError } = useNotificationContext();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<
    'lastname-desc' | 'lastname-asc' | 'firstname-desc' | 'firstname-asc' | 'date-desc' | 'date-asc'
  >('lastname-desc');
  const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; patientId: number } | null>(
    null
  );
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);

  const filteredAndSortedPatients = React.useMemo(() => {
    let filtered = patients;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = patients.filter(patient => {
        const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase();
        const phone = patient.phone?.toLowerCase() || '';
        const email = patient.email?.toLowerCase() || '';
        const city = patient.city?.toLowerCase() || '';
        const address = patient.address?.toLowerCase() || '';

        return (
          fullName.includes(query) ||
          phone.includes(query) ||
          email.includes(query) ||
          city.includes(query) ||
          address.includes(query)
        );
      });
    }

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'lastname-asc': {
          const aLastName = (a.lastName || '').toLowerCase();
          const bLastName = (b.lastName || '').toLowerCase();
          if (aLastName !== bLastName) {
            return aLastName.localeCompare(bLastName);
          }
          const aFirstName = (a.firstName || '').toLowerCase();
          const bFirstName = (b.firstName || '').toLowerCase();
          return aFirstName.localeCompare(bFirstName);
        }
        case 'lastname-desc': {
          const aLastName = (a.lastName || '').toLowerCase();
          const bLastName = (b.lastName || '').toLowerCase();
          if (aLastName !== bLastName) {
            return bLastName.localeCompare(aLastName);
          }
          const aFirstName = (a.firstName || '').toLowerCase();
          const bFirstName = (b.firstName || '').toLowerCase();
          return bFirstName.localeCompare(aFirstName);
        }
        case 'firstname-asc': {
          const aFirstName = (a.firstName || '').toLowerCase();
          const bFirstName = (b.firstName || '').toLowerCase();
          if (aFirstName !== bFirstName) {
            return aFirstName.localeCompare(bFirstName);
          }
          const aLastName = (a.lastName || '').toLowerCase();
          const bLastName = (b.lastName || '').toLowerCase();
          return aLastName.localeCompare(bLastName);
        }
        case 'firstname-desc': {
          const aFirstName = (a.firstName || '').toLowerCase();
          const bFirstName = (b.firstName || '').toLowerCase();
          if (aFirstName !== bFirstName) {
            return bFirstName.localeCompare(aFirstName);
          }
          const aLastName = (a.lastName || '').toLowerCase();
          const bLastName = (b.lastName || '').toLowerCase();
          return bLastName.localeCompare(aLastName);
        }
        case 'date-asc': {
          const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return aDate - bDate;
        }
        case 'date-desc': {
          const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bDate - aDate;
        }
        default:
          return 0;
      }
    });
  }, [patients, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedPatients.length / pageSize));
  const clampedPage = Math.min(currentPage, totalPages - 1);

  useEffect(() => {
    setCurrentPage(0);
  }, [searchQuery, sortBy, pageSize]);

  useEffect(() => {
    if (currentPage !== clampedPage) {
      setCurrentPage(clampedPage);
    }
  }, [currentPage, clampedPage]);

  const paginatedPatients = React.useMemo(() => {
    const startIndex = clampedPage * pageSize;
    return filteredAndSortedPatients.slice(startIndex, startIndex + pageSize);
  }, [clampedPage, filteredAndSortedPatients, pageSize]);

  const handleDelete = (id: number) => {
    setConfirmDelete({ isOpen: true, patientId: id });
  };

  const confirmDeletePatient = async () => {
    if (!confirmDelete) return;
    try {
      await window.electronAPI.patients.delete(confirmDelete.patientId);
      onRefresh();
      setConfirmDelete(null);
    } catch (error) {
      console.error('Error deleting patient:', error);
      showError(t('patients.deleteError'));
      setConfirmDelete(null);
    }
  };

  return (
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {t('patients.listTitle')}
        </Typography>
        <Button type="button" variant="contained" color="primary" onClick={onNewPatient}>
          + {t('patients.newPatient')}
        </Button>
      </Box>

      <Box sx={{ ...layoutSx.formCard, mb: 4, width: '100%', maxWidth: '100%' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' },
            gap: 2,
          }}
        >
          <TextField
            id="patient-search"
            label={t('patients.search')}
            placeholder={t('patients.searchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            fullWidth
            size="small"
            variant="outlined"
            margin="none"
          />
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
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {filteredAndSortedPatients.length} {t('patients.found')}
          </Typography>
        ) : null}
      </Box>

      <Box sx={layoutSx.listContainer}>
        {patients.length === 0 ? (
          <EmptyState description={t('patients.noPatients')} />
        ) : filteredAndSortedPatients.length === 0 ? (
          <EmptyState description={t('patients.noPatientsFound', { query: searchQuery })} />
        ) : (
          <>
            {paginatedPatients.map(patient => (
              <Box
                key={patient.id}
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
            ))}
            <Box
              sx={{
                mt: 2,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {filteredAndSortedPatients.length} patients - page {clampedPage + 1} / {totalPages}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TextField
                  id="patient-page-size"
                  select
                  label="Rows"
                  size="small"
                  value={String(pageSize)}
                  onChange={event => setPageSize(Number(event.target.value))}
                  sx={{ minWidth: 100 }}
                >
                  <MenuItem value="25">25</MenuItem>
                  <MenuItem value="50">50</MenuItem>
                  <MenuItem value="100">100</MenuItem>
                </TextField>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  size="small"
                  onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
                  disabled={clampedPage === 0}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  size="small"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages - 1, prev + 1))}
                  disabled={clampedPage >= totalPages - 1}
                >
                  Next
                </Button>
              </Box>
            </Box>
          </>
        )}
      </Box>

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
    </Box>
  );
};

export default PatientsView;
