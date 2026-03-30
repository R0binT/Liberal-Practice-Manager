import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Patient } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Button, ConfirmDialog, EmptyState } from './shared';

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

  // Filter and sort patients
  const filteredAndSortedPatients = React.useMemo(() => {
    let filtered = patients;

    // Apply search filter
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

    // Sort based on selected option
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'lastname-asc': {
          const aLastName = (a.lastName || '').toLowerCase();
          const bLastName = (b.lastName || '').toLowerCase();
          if (aLastName !== bLastName) {
            return aLastName.localeCompare(bLastName);
          }
          // If last names are equal, sort by first name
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
          // If last names are equal, sort by first name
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
          // If first names are equal, sort by last name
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
          // If first names are equal, sort by last name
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
    <div className="view active">
      <div className="view-header">
        <h2>{t('patients.listTitle')}</h2>
        <Button type="button" variant="primary" onClick={onNewPatient}>
          + {t('patients.newPatient')}
        </Button>
      </div>

      {/* Filter Section */}
      <div
        className="form"
        style={{ marginBottom: '2rem', padding: '1.5rem', width: '100%', maxWidth: '100%' }}
      >
        <div className="form-row">
          <div className="form-group" style={{ flex: 2 }}>
            <label htmlFor="patient-search">{t('patients.search')}</label>
            <input
              type="text"
              id="patient-search"
              placeholder={t('patients.searchPlaceholder')}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '0.75rem',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '1rem',
              }}
            />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label htmlFor="patient-sort">{t('patients.sortBy')}</label>
            <select
              id="patient-sort"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as typeof sortBy)}
              style={{
                width: '100%',
                padding: '0.75rem',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '1rem',
              }}
            >
              <option value="lastname-desc">{t('patients.sortLastNameDesc')}</option>
              <option value="lastname-asc">{t('patients.sortLastNameAsc')}</option>
              <option value="firstname-desc">{t('patients.sortFirstNameDesc')}</option>
              <option value="firstname-asc">{t('patients.sortFirstNameAsc')}</option>
              <option value="date-desc">{t('patients.sortDateDesc')}</option>
              <option value="date-asc">{t('patients.sortDateAsc')}</option>
            </select>
          </div>
        </div>
        {searchQuery && (
          <div style={{ marginTop: '0.5rem', color: '#7f8c8d', fontSize: '0.9rem' }}>
            {filteredAndSortedPatients.length} {t('patients.found')}
          </div>
        )}
      </div>

      <div className="list-container">
        {patients.length === 0 ? (
          <EmptyState description={t('patients.noPatients')} />
        ) : filteredAndSortedPatients.length === 0 ? (
          <EmptyState description={t('patients.noPatientsFound', { query: searchQuery })} />
        ) : (
          filteredAndSortedPatients.map(patient => (
            <div
              key={patient.id}
              className="patient-item"
              onClick={() => patient.id && onViewPatient(patient.id)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  patient.id && onViewPatient(patient.id);
                }
              }}
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
            >
              <div className="patient-info">
                <h3>
                  {patient.firstName} {patient.lastName}
                </h3>
                <p>
                  {patient.phone ? `Tél: ${patient.phone}` : ''}
                  {patient.email ? ` | Email: ${patient.email}` : ''}
                  {patient.city ? ` | ${patient.city}` : ''}
                </p>
              </div>
              <div className="patient-actions" onClick={e => e.stopPropagation()}>
                <Button
                  type="button"
                  variant="primary"
                  size="small"
                  onClick={() => patient.id && onViewPatient(patient.id)}
                >
                  {t('patients.manage')}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="small"
                  onClick={() => patient.id && onEditPatient(patient.id)}
                >
                  {t('common.edit')}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="small"
                  onClick={() => patient.id && handleDelete(patient.id)}
                >
                  {t('common.delete')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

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
    </div>
  );
};

export default PatientsView;
