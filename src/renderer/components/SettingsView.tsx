import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { Patient, PatientImportMatch, MissingAppointmentFromImport } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import AppointmentsMissingFromImportModal from './AppointmentsMissingFromImportModal';
import PatientMergeModal from './PatientMergeModal';
import { ConfirmDialog, FormSelect } from './shared';
import '../styles/settings.css';

interface SettingsViewProps {
  onRefreshPatients?: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ onRefreshPatients }) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState('fr');
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [importMatches, setImportMatches] = useState<PatientImportMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [importStats, setImportStats] = useState({ imported: 0, updated: 0 });
  const [missingAppointments, setMissingAppointments] = useState<MissingAppointmentFromImport[]>(
    []
  );
  const [showMissingAppointmentsModal, setShowMissingAppointmentsModal] = useState(false);

  useEffect(() => {
    // Load saved preferences
    const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
    const savedLanguage = localStorage.getItem('app-language') || 'fr';

    setDarkMode(savedDarkMode);
    setLanguage(savedLanguage);

    // Apply dark mode
    if (savedDarkMode) {
      document.documentElement.classList.add('dark-mode');
    }
  }, []);

  const handleDarkModeToggle = (enabled: boolean) => {
    setDarkMode(enabled);
    localStorage.setItem('dark-mode', enabled.toString());

    if (enabled) {
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
    }
  };

  const handleLanguageChange = (newLanguage: string) => {
    setLanguage(newLanguage);
    i18n.changeLanguage(newLanguage);
    localStorage.setItem('app-language', newLanguage);
  };

  const handleExport = async () => {
    try {
      const result = await window.electronAPI.data.export();
      if (result.cancelled) {
        return;
      }
      if (result.success && result.path) {
        showSuccess(t('settings.data.exportSuccess', { path: result.path }), result.path);
      } else {
        showError(t('settings.data.exportError', { error: result.error || 'Unknown error' }));
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      showError(t('settings.data.exportError', { error: 'Unknown error' }));
    }
  };

  const handleImportClick = () => {
    setShowImportConfirm(true);
  };

  const handleImportConfirm = async () => {
    setShowImportConfirm(false);
    try {
      const result = await window.electronAPI.data.import();
      if (result.cancelled) {
        return;
      }
      if (result.success) {
        showSuccess(t('settings.data.importSuccess'));
        // Note: Data will be refreshed when user navigates to other views
      } else {
        showError(t('settings.data.importError', { error: result.error || 'Unknown error' }));
      }
    } catch (error) {
      console.error('Error importing data:', error);
      showError(t('settings.data.importError', { error: 'Unknown error' }));
    }
  };

  const handleDoctolibImportPatients = async () => {
    try {
      const result = await window.electronAPI.doctolib.importPatients();
      if (result.cancelled) {
        return;
      }
      if (result.success && result.matches) {
        // Start interactive import process
        setImportMatches(result.matches);
        setCurrentMatchIndex(0);
        const initialStats = { imported: 0, updated: 0 };
        setImportStats(initialStats);
        processNextMatch(result.matches, 0, initialStats);
      } else if (result.success) {
        // No matches to process (empty file)
        showSuccess('No patients to import');
      } else {
        showError(t('settings.data.importError', { error: result.error || 'Unknown error' }));
      }
    } catch (error) {
      console.error('Error importing patients from Doctolib:', error);
      showError(t('settings.data.importError', { error: 'Unknown error' }));
    }
  };

  const processNextMatch = async (
    matches: PatientImportMatch[],
    index: number,
    stats: { imported: number; updated: number }
  ) => {
    if (index >= matches.length) {
      // All matches processed
      let message = '';
      if (stats.imported > 0 && stats.updated > 0) {
        message = `Import successful: ${stats.imported} patient(s) imported, ${stats.updated} patient(s) updated`;
      } else if (stats.imported > 0) {
        message = `Import successful: ${stats.imported} patient(s) imported`;
      } else if (stats.updated > 0) {
        message = `Update successful: ${stats.updated} patient(s) updated`;
      } else {
        message = 'No patients imported or updated';
      }
      showSuccess(message);
      setImportMatches([]);
      setCurrentMatchIndex(0);
      setShowMergeModal(false);
      setImportStats({ imported: 0, updated: 0 });

      // Refresh patients list
      if (onRefreshPatients) {
        onRefreshPatients();
      }
      return;
    }

    const match = matches[index];

    // If matched by doctolibId, auto-merge
    if (match.matchType === 'doctolibId' && match.existingPatient?.id) {
      const result = await window.electronAPI.doctolib.processPatient(
        match.importedPatient,
        match.existingPatient.id,
        true
      );
      const newStats = { ...stats };
      if (result.success) {
        newStats.updated += 1;
        setImportStats(newStats);
      }
      // Process next match
      processNextMatch(matches, index + 1, newStats);
    }
    // If matched by name, show modal for confirmation
    else if (match.matchType === 'name' && match.existingPatient?.id) {
      setCurrentMatchIndex(index);
      setShowMergeModal(true);
    }
    // No match, create new patient
    else {
      const result = await window.electronAPI.doctolib.processPatient(
        match.importedPatient,
        null,
        false
      );
      const newStats = { ...stats };
      if (result.success) {
        newStats.imported += 1;
        setImportStats(newStats);
      }
      // Process next match
      processNextMatch(matches, index + 1, newStats);
    }
  };

  const handleMergeConfirm = async (shouldMerge: boolean) => {
    const match = importMatches[currentMatchIndex];
    if (!match) return;

    const result = await window.electronAPI.doctolib.processPatient(
      match.importedPatient,
      shouldMerge && match.existingPatient?.id ? match.existingPatient.id : null,
      shouldMerge
    );

    const newStats = { ...importStats };
    if (result.success) {
      if (shouldMerge) {
        newStats.updated += 1;
      } else {
        newStats.imported += 1;
      }
      setImportStats(newStats);
    }

    setShowMergeModal(false);
    // Process next match
    processNextMatch(importMatches, currentMatchIndex + 1, newStats);
  };

  const handleDoctolibImportAppointments = async () => {
    try {
      const result = await window.electronAPI.doctolib.importAppointments();
      if (result.cancelled) {
        return;
      }
      if (result.success) {
        const imported = result.imported || 0;
        const updated = result.updated || 0;
        let message = '';
        if (imported > 0 && updated > 0) {
          message = `Import successful: ${imported} appointment(s) imported, ${updated} appointment(s) updated`;
        } else if (imported > 0) {
          message = `Import successful: ${imported} appointment(s) imported`;
        } else if (updated > 0) {
          message = `Update successful: ${updated} appointment(s) updated`;
        } else {
          message = 'No appointments imported or updated';
        }
        if (result.errors) {
          message += ` (${result.errors})`;
        }
        showSuccess(message);
        if (result.missingFromImport && result.missingFromImport.length > 0) {
          setMissingAppointments(result.missingFromImport);
          setShowMissingAppointmentsModal(true);
        }
      } else {
        showError(t('settings.data.importError', { error: result.error || 'Unknown error' }));
      }
    } catch (error) {
      console.error('Error importing appointments from Doctolib:', error);
      showError(t('settings.data.importError', { error: 'Unknown error' }));
    }
  };

  const handleMissingAppointmentsConfirm = async (idsToDelete: number[]) => {
    try {
      for (const id of idsToDelete) {
        await window.electronAPI.billing.delete(id);
      }
      if (idsToDelete.length > 0) {
        showSuccess(
          t('settings.import.missingAppointments.deletedSuccess', { count: idsToDelete.length })
        );
      }
    } catch (error) {
      console.error('Error deleting missing appointments:', error);
      showError(t('settings.data.importError', { error: 'Unknown error' }));
    } finally {
      setMissingAppointments([]);
      setShowMissingAppointmentsModal(false);
    }
  };

  const handleMissingAppointmentsClose = () => {
    setMissingAppointments([]);
    setShowMissingAppointmentsModal(false);
  };

  return (
    <div className="view active">
      <div className="view-header">
        <h2>{t('settings.title')}</h2>
      </div>

      <div className="settings-container">
        {/* Appearance Section */}
        <div className="settings-section">
          <h3 className="settings-section-title">{t('settings.appearance.title')}</h3>
          <div className="settings-item">
            <div className="settings-item-content">
              <label htmlFor="dark-mode-toggle" className="settings-label">
                {t('settings.appearance.darkMode')}
              </label>
              <p className="settings-description">{t('settings.appearance.darkModeDescription')}</p>
            </div>
            <div className="settings-item-control">
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  id="dark-mode-toggle"
                  checked={darkMode}
                  onChange={e => handleDarkModeToggle(e.target.checked)}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>
          </div>
        </div>

        {/* Language Section */}
        <div className="settings-section">
          <h3 className="settings-section-title">{t('settings.language.title')}</h3>
          <div className="settings-item">
            <div className="settings-item-content">
              <label htmlFor="language-select" className="settings-label">
                {t('settings.language.select')}
              </label>
            </div>
            <div className="settings-item-control">
              <FormSelect
                id="language-select"
                name="language"
                value={language}
                onChange={e => handleLanguageChange(e.target.value)}
                options={[
                  { value: 'fr', label: t('settings.language.french') },
                  { value: 'en', label: t('settings.language.english') },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Data Export/Import Section */}
        <div className="settings-section">
          <h3 className="settings-section-title">{t('settings.data.title')}</h3>
          <p className="settings-description">{t('settings.data.description')}</p>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            <button type="button" className="btn btn-secondary" onClick={handleExport}>
              📥 {t('settings.data.export')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleImportClick}>
              📤 {t('settings.data.import')}
            </button>
          </div>

          {/* Doctolib Import Section */}
          <div
            style={{
              marginTop: '2rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h4 style={{ marginBottom: '0.5rem' }}>🔗 Import from Doctolib</h4>
            <p className="settings-description" style={{ marginBottom: '1rem' }}>
              Import your patients and appointments from CSV files exported by Doctolib.
            </p>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleDoctolibImportPatients}
              >
                👥 Import patients (CSV)
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleDoctolibImportAppointments}
              >
                📅 Import appointments (CSV)
              </button>
            </div>
            <small style={{ color: 'var(--color-info)', display: 'block', marginTop: '0.5rem' }}>
              💡 Import patients first, then appointments. Appointments will be automatically
              matched to patients by name.
            </small>
          </div>
          <small style={{ color: 'var(--color-danger)', display: 'block', marginTop: '0.5rem' }}>
            ⚠️ {t('settings.data.importWarning')}
          </small>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showImportConfirm}
        title={t('settings.data.importConfirmTitle')}
        message={t('settings.data.importConfirmMessage')}
        confirmText={t('settings.data.importConfirm')}
        cancelText={t('common.cancel')}
        variant="warning"
        onConfirm={handleImportConfirm}
        onCancel={() => setShowImportConfirm(false)}
      />

      {importMatches.length > 0 &&
        currentMatchIndex < importMatches.length &&
        importMatches[currentMatchIndex]?.existingPatient && (
          <PatientMergeModal
            isOpen={showMergeModal}
            importedPatient={importMatches[currentMatchIndex].importedPatient}
            existingPatient={importMatches[currentMatchIndex].existingPatient!}
            onConfirm={() => handleMergeConfirm(true)}
            onCancel={() => handleMergeConfirm(false)}
          />
        )}

      <AppointmentsMissingFromImportModal
        isOpen={showMissingAppointmentsModal}
        appointments={missingAppointments}
        onConfirm={handleMissingAppointmentsConfirm}
        onClose={handleMissingAppointmentsClose}
      />
    </div>
  );
};

export default SettingsView;
