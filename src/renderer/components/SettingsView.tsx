import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  FORM_CONTROL,
  FORM_ERROR_TEXT,
  SETTINGS_CONTAINER,
  SETTINGS_DESCRIPTION,
  SETTINGS_ITEM,
  SETTINGS_ITEM_CONTENT,
  SETTINGS_ITEM_CONTROL,
  SETTINGS_LABEL,
  SETTINGS_SECTION,
  SETTINGS_SECTION_TITLE,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';

import {
  MIN_APP_PASSWORD_LENGTH,
  type MissingAppointmentFromImport,
  type PatientImportMatch,
  type SyncConfig,
  type SyncStatus,
  type TriggerSyncResult,
} from '../../shared/types';
import {
  readSessionIdleLockMinutes,
  SESSION_IDLE_LOCK_ALLOWED_MINUTES,
  writeSessionIdleLockMinutes,
  type SessionIdleLockMinutes,
} from '../config/session-auto-lock';
import { useNotificationContext } from '../contexts/NotificationContext';
import { applyDarkModeToDocument } from '../lib/dark-mode-dom';

import AppointmentsMissingFromImportModal from './AppointmentsMissingFromImportModal';
import PatientMergeModal from './PatientMergeModal';
import { Button, ConfirmDialog, FormInput, FormSelect } from './shared';
import '../styles/settings.css';

type UnlockKeyFormat = Awaited<ReturnType<Window['electronAPI']['auth']['getUnlockKeyFormat']>>;

interface SettingsViewProps {
  onRefreshPatients?: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ onRefreshPatients }) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  // Backend sync is not available yet; hide the whole section until it's ready.
  const isBackendSyncAvailable = false;
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState('fr');
  const [idleLockMinutes, setIdleLockMinutes] = useState<SessionIdleLockMinutes>(() =>
    readSessionIdleLockMinutes()
  );
  const [osUnlockUi, setOsUnlockUi] = useState<{ supported: boolean; enabled: boolean } | null>(
    null
  );
  const [isOsUnlockActionPending, setIsOsUnlockActionPending] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [importMatches, setImportMatches] = useState<PatientImportMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [importStats, setImportStats] = useState({ imported: 0, updated: 0 });
  const [missingAppointments, setMissingAppointments] = useState<MissingAppointmentFromImport[]>(
    []
  );
  const [showMissingAppointmentsModal, setShowMissingAppointmentsModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [syncConfigForm, setSyncConfigForm] = useState<{
    endpointUrl: string;
    deviceId: string;
    authToken: string;
  }>({
    endpointUrl: '',
    deviceId: '',
    authToken: '',
  });
  const [isSyncStatusLoading, setIsSyncStatusLoading] = useState(false);
  const [isSyncActionLoading, setIsSyncActionLoading] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<TriggerSyncResult | null>(null);
  const [syncResultMessage, setSyncResultMessage] = useState<string | null>(null);
  const [unlockKeyFormat, setUnlockKeyFormat] = useState<UnlockKeyFormat | null>(null);
  const [isAppPasswordLoading, setIsAppPasswordLoading] = useState<boolean>(true);
  const [migratePassword, setMigratePassword] = useState('');
  const [migratePasswordConfirm, setMigratePasswordConfirm] = useState('');
  const [changePassword, setChangePassword] = useState('');
  const [changePasswordConfirm, setChangePasswordConfirm] = useState('');
  const [appPasswordFormError, setAppPasswordFormError] = useState('');

  useEffect(() => {
    // Load saved preferences
    const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
    const savedLanguage = localStorage.getItem('app-language') || 'fr';

    setDarkMode(savedDarkMode);
    setLanguage(savedLanguage);

    applyDarkModeToDocument(savedDarkMode);
  }, []);

  const refreshUnlockKeyFormat = useCallback(async (): Promise<void> => {
    setIsAppPasswordLoading(true);
    try {
      const format = await window.electronAPI.auth.getUnlockKeyFormat();
      setUnlockKeyFormat(format);
    } catch (error) {
      console.error('getUnlockKeyFormat:', error);
      showError(t('settings.appPassword.loadError'));
      setUnlockKeyFormat(null);
    } finally {
      setIsAppPasswordLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void refreshUnlockKeyFormat();
  }, [refreshUnlockKeyFormat]);

  const refreshOsUnlockUi = useCallback(async (): Promise<void> => {
    try {
      const state = await window.electronAPI.auth.getOsUnlockState();
      setOsUnlockUi(state);
    } catch (error) {
      console.error('getOsUnlockState:', error);
      setOsUnlockUi(null);
    }
  }, []);

  useEffect(() => {
    if (unlockKeyFormat !== 'legacy' && unlockKeyFormat !== 'password') {
      setOsUnlockUi(null);
      return;
    }
    void refreshOsUnlockUi();
  }, [unlockKeyFormat, refreshOsUnlockUi]);

  const handleEnableOsUnlock = async (): Promise<void> => {
    setIsOsUnlockActionPending(true);
    try {
      await window.electronAPI.auth.enableOsUnlock();
      showSuccess(t('settings.osUnlock.enableSuccess'));
      await refreshOsUnlockUi();
    } catch (error) {
      console.error('enableOsUnlock:', error);
      showError(t('settings.osUnlock.enableError'));
    } finally {
      setIsOsUnlockActionPending(false);
    }
  };

  const handleDisableOsUnlock = async (): Promise<void> => {
    setIsOsUnlockActionPending(true);
    try {
      await window.electronAPI.auth.disableOsUnlock();
      showSuccess(t('settings.osUnlock.disableSuccess'));
      await refreshOsUnlockUi();
    } catch (error) {
      console.error('disableOsUnlock:', error);
      showError(t('settings.osUnlock.disableError'));
    } finally {
      setIsOsUnlockActionPending(false);
    }
  };

  const handleMigrateAppPassword = async (): Promise<void> => {
    setAppPasswordFormError('');
    if (migratePassword.length < MIN_APP_PASSWORD_LENGTH) {
      setAppPasswordFormError(
        t('settings.appPassword.passwordTooShort', { min: MIN_APP_PASSWORD_LENGTH })
      );
      return;
    }
    if (migratePassword !== migratePasswordConfirm) {
      setAppPasswordFormError(t('settings.appPassword.passwordMismatch'));
      return;
    }
    try {
      await window.electronAPI.auth.migrateToAppPassword(migratePassword);
      setMigratePassword('');
      setMigratePasswordConfirm('');
      showSuccess(t('settings.appPassword.migrateSuccess'));
      await refreshUnlockKeyFormat();
    } catch (error) {
      console.error('migrateToAppPassword:', error);
      showError(t('settings.appPassword.migrateError'));
    }
  };

  const handleChangeAppPassword = async (): Promise<void> => {
    setAppPasswordFormError('');
    if (changePassword.length < MIN_APP_PASSWORD_LENGTH) {
      setAppPasswordFormError(
        t('settings.appPassword.passwordTooShort', { min: MIN_APP_PASSWORD_LENGTH })
      );
      return;
    }
    if (changePassword !== changePasswordConfirm) {
      setAppPasswordFormError(t('settings.appPassword.passwordMismatch'));
      return;
    }
    try {
      await window.electronAPI.auth.changeAppPassword(changePassword);
      setChangePassword('');
      setChangePasswordConfirm('');
      showSuccess(t('settings.appPassword.changeSuccess'));
      await refreshUnlockKeyFormat();
    } catch (error) {
      console.error('changeAppPassword:', error);
      showError(t('settings.appPassword.changeError'));
    }
  };

  const handleDarkModeToggle = (enabled: boolean) => {
    setDarkMode(enabled);
    localStorage.setItem('dark-mode', enabled.toString());

    applyDarkModeToDocument(enabled);
  };

  const handleLanguageChange = (newLanguage: string) => {
    setLanguage(newLanguage);
    i18n.changeLanguage(newLanguage);
    localStorage.setItem('app-language', newLanguage);
  };

  const idleLockSelectOptions = useMemo(
    () =>
      SESSION_IDLE_LOCK_ALLOWED_MINUTES.map(minutes => ({
        value: String(minutes),
        label:
          minutes === 0
            ? t('settings.sessionLock.off')
            : t('settings.sessionLock.minutes', { count: minutes }),
      })),
    [t]
  );

  const handleIdleLockChange = (value: string): void => {
    const parsed = Number.parseInt(value, 10);
    const next: SessionIdleLockMinutes =
      SESSION_IDLE_LOCK_ALLOWED_MINUTES.find(m => m === parsed) ?? 0;
    writeSessionIdleLockMinutes(next);
    setIdleLockMinutes(next);
  };

  const handleSyncFormChange = (field: 'endpointUrl' | 'deviceId' | 'authToken', value: string) => {
    setSyncConfigForm(previous => ({
      ...previous,
      [field]: value,
    }));
  };

  const formatSyncDateTime = (value: string | null): string => {
    if (!value) {
      return t('settings.sync.notAvailable');
    }
    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) {
      return value;
    }
    return parsedDate.toLocaleString(i18n.language === 'fr' ? 'fr-FR' : 'en-US');
  };

  const buildSyncResultMessage = (result: TriggerSyncResult): string => {
    if (!result.success) {
      return t('settings.sync.resultError', {
        error: result.error || t('settings.import.unknownError'),
      });
    }
    const pushedChanges = result.pushedChanges ?? 0;
    const pulledChanges = result.pulledChanges ?? 0;
    const remainingPending = result.remainingPending ?? 0;
    if (remainingPending > 0) {
      return t('settings.sync.resultWithPendingWarning', {
        pushed: pushedChanges,
        pulled: pulledChanges,
        remaining: remainingPending,
      });
    }
    return t('settings.sync.resultSuccess', {
      pushed: pushedChanges,
      pulled: pulledChanges,
      remaining: remainingPending,
    });
  };

  const handleRefreshSyncStatus = useCallback(async () => {
    setIsSyncStatusLoading(true);
    try {
      const status = await window.electronAPI.sync.getStatus();
      setSyncStatus(status);
    } catch (error) {
      console.error('Error refreshing sync status:', error);
      showError(t('settings.sync.refreshError', { error: t('settings.import.unknownError') }));
    } finally {
      setIsSyncStatusLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void handleRefreshSyncStatus();
  }, [handleRefreshSyncStatus]);

  const handleSaveSyncConfig = async () => {
    const endpointUrl = syncConfigForm.endpointUrl.trim();
    const deviceId = syncConfigForm.deviceId.trim();
    const authToken = syncConfigForm.authToken.trim();
    if (!endpointUrl || !deviceId || !authToken) {
      showError(t('settings.sync.missingConfigFields'));
      return;
    }
    const config: SyncConfig = {
      provider: 'http-backend',
      endpointUrl,
      deviceId,
      authToken,
    };
    setIsSyncActionLoading(true);
    try {
      const status = await window.electronAPI.sync.saveConfig(config);
      setSyncStatus(status);
      setSyncResultMessage(null);
      setLastSyncResult(null);
      showSuccess(t('settings.sync.saveSuccess'));
      setSyncConfigForm(previous => ({
        ...previous,
        authToken: '',
      }));
    } catch (error) {
      console.error('Error saving sync config:', error);
      showError(t('settings.sync.saveError', { error: t('settings.import.unknownError') }));
    } finally {
      setIsSyncActionLoading(false);
    }
  };

  const handleTriggerSync = async () => {
    setIsSyncActionLoading(true);
    try {
      const result = await window.electronAPI.sync.trigger();
      setLastSyncResult(result);
      setSyncResultMessage(buildSyncResultMessage(result));
      await handleRefreshSyncStatus();
      if (!result.success) {
        showError(
          t('settings.sync.triggerError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
        return;
      }
      showSuccess(t('settings.sync.triggerSuccess'));
    } catch (error) {
      console.error('Error triggering sync:', error);
      showError(t('settings.sync.triggerError', { error: t('settings.import.unknownError') }));
    } finally {
      setIsSyncActionLoading(false);
    }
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
        showError(
          t('settings.data.exportError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      showError(t('settings.data.exportError', { error: t('settings.import.unknownError') }));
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
        showError(
          t('settings.data.importError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error importing data:', error);
      showError(t('settings.data.importError', { error: t('settings.import.unknownError') }));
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
        showSuccess(t('settings.import.noPatientsToImport'));
      } else {
        showError(
          t('settings.data.importError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error importing patients from Doctolib:', error);
      showError(t('settings.data.importError', { error: t('settings.import.unknownError') }));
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
        message = t('settings.import.importSuccessfulPatientsAndUpdated', {
          imported: stats.imported,
          updated: stats.updated,
        });
      } else if (stats.imported > 0) {
        message = t('settings.import.importSuccessfulPatientsImported', {
          imported: stats.imported,
        });
      } else if (stats.updated > 0) {
        message = t('settings.import.updateSuccessfulPatientsUpdated', {
          updated: stats.updated,
        });
      } else {
        message = t('settings.import.noPatientsImportedOrUpdated');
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
          message = t('settings.import.importSuccessfulAppointmentsAndUpdated', {
            imported,
            updated,
          });
        } else if (imported > 0) {
          message = t('settings.import.importSuccessfulAppointmentsImported', { imported });
        } else if (updated > 0) {
          message = t('settings.import.updateSuccessfulAppointmentsUpdated', { updated });
        } else {
          message = t('settings.import.noAppointmentsImportedOrUpdated');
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
        showError(
          t('settings.data.importError', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error importing appointments from Doctolib:', error);
      showError(t('settings.data.importError', { error: t('settings.import.unknownError') }));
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
      showError(t('settings.data.importError', { error: t('settings.import.unknownError') }));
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
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <h2 className={VIEW_HEADER_TITLE}>{t('settings.title')}</h2>
      </div>

      <div className={SETTINGS_CONTAINER}>
        {/* Appearance Section */}
        <div className={SETTINGS_SECTION}>
          <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.appearance.title')}</h3>
          <div className={SETTINGS_ITEM}>
            <div className={SETTINGS_ITEM_CONTENT}>
              <label htmlFor="dark-mode-toggle" className={SETTINGS_LABEL}>
                {t('settings.appearance.darkMode')}
              </label>
              <p className={SETTINGS_DESCRIPTION}>{t('settings.appearance.darkModeDescription')}</p>
            </div>
            <div className={SETTINGS_ITEM_CONTROL}>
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
        <div className={SETTINGS_SECTION}>
          <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.language.title')}</h3>
          <div className={SETTINGS_ITEM}>
            <div className={SETTINGS_ITEM_CONTENT}>
              <label htmlFor="language-select" className={SETTINGS_LABEL}>
                {t('settings.language.select')}
              </label>
            </div>
            <div className={SETTINGS_ITEM_CONTROL}>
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

        <div className={SETTINGS_SECTION}>
          <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.appPassword.title')}</h3>
          <p className={SETTINGS_DESCRIPTION}>{t('settings.appPassword.description')}</p>
          {isAppPasswordLoading ? (
            <p className={SETTINGS_DESCRIPTION}>{t('common.loading')}</p>
          ) : unlockKeyFormat === 'legacy' ? (
            <>
              <p className={SETTINGS_LABEL}>{t('settings.appPassword.legacyBadge')}</p>
              <h4 className={SETTINGS_LABEL} style={{ marginTop: '1rem' }}>
                {t('settings.appPassword.migrateTitle')}
              </h4>
              <p className={SETTINGS_DESCRIPTION}>{t('settings.appPassword.migrateDescription')}</p>
              <div style={{ maxWidth: '28rem', marginTop: '0.75rem' }}>
                <FormInput
                  id="settings-migrate-app-password"
                  name="settings-migrate-app-password"
                  type="password"
                  autoComplete="new-password"
                  label={t('settings.appPassword.migratePassword')}
                  value={migratePassword}
                  onChange={event => setMigratePassword(event.target.value)}
                />
                <FormInput
                  id="settings-migrate-app-password-confirm"
                  name="settings-migrate-app-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  label={t('settings.appPassword.migratePasswordConfirm')}
                  value={migratePasswordConfirm}
                  onChange={event => setMigratePasswordConfirm(event.target.value)}
                />
                {appPasswordFormError ? (
                  <p className={FORM_ERROR_TEXT} role="alert">
                    {appPasswordFormError}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="primary"
                  style={{ marginTop: '0.75rem' }}
                  onClick={() => void handleMigrateAppPassword()}
                >
                  {t('settings.appPassword.migrateSubmit')}
                </Button>
              </div>
            </>
          ) : unlockKeyFormat === 'password' ? (
            <>
              <p className={SETTINGS_LABEL}>{t('settings.appPassword.passwordBadge')}</p>
              <h4 className={SETTINGS_LABEL} style={{ marginTop: '1rem' }}>
                {t('settings.appPassword.changeTitle')}
              </h4>
              <p className={SETTINGS_DESCRIPTION}>{t('settings.appPassword.changeDescription')}</p>
              <div style={{ maxWidth: '28rem', marginTop: '0.75rem' }}>
                <FormInput
                  id="settings-change-app-password"
                  name="settings-change-app-password"
                  type="password"
                  autoComplete="new-password"
                  label={t('settings.appPassword.changePassword')}
                  value={changePassword}
                  onChange={event => setChangePassword(event.target.value)}
                />
                <FormInput
                  id="settings-change-app-password-confirm"
                  name="settings-change-app-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  label={t('settings.appPassword.changePasswordConfirm')}
                  value={changePasswordConfirm}
                  onChange={event => setChangePasswordConfirm(event.target.value)}
                />
                {appPasswordFormError ? (
                  <p className={FORM_ERROR_TEXT} role="alert">
                    {appPasswordFormError}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="primary"
                  style={{ marginTop: '0.75rem' }}
                  onClick={() => void handleChangeAppPassword()}
                >
                  {t('settings.appPassword.changeSubmit')}
                </Button>
              </div>
            </>
          ) : (
            <p className={SETTINGS_DESCRIPTION}>{t('settings.appPassword.loadError')}</p>
          )}
        </div>

        <div className={SETTINGS_SECTION}>
          <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.sessionLock.title')}</h3>
          <p className={SETTINGS_DESCRIPTION}>{t('settings.sessionLock.description')}</p>
          <div className={SETTINGS_ITEM}>
            <div className={SETTINGS_ITEM_CONTENT}>
              <label htmlFor="session-idle-lock-select" className={SETTINGS_LABEL}>
                {t('settings.sessionLock.idleLabel')}
              </label>
              <p className={SETTINGS_DESCRIPTION}>{t('settings.sessionLock.idleHint')}</p>
            </div>
            <div className={SETTINGS_ITEM_CONTROL}>
              <FormSelect
                id="session-idle-lock-select"
                name="session-idle-lock-minutes"
                value={String(idleLockMinutes)}
                onChange={event => handleIdleLockChange(event.target.value)}
                options={idleLockSelectOptions}
                aria-label={t('settings.sessionLock.idleSelectAria')}
              />
            </div>
          </div>
        </div>

        {!isAppPasswordLoading &&
        (unlockKeyFormat === 'legacy' || unlockKeyFormat === 'password') ? (
          <div className={SETTINGS_SECTION}>
            <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.osUnlock.title')}</h3>
            <p className={SETTINGS_DESCRIPTION}>{t('settings.osUnlock.description')}</p>
            {osUnlockUi === null ? (
              <p className={SETTINGS_DESCRIPTION}>{t('common.loading')}</p>
            ) : !osUnlockUi.supported ? (
              <p className={SETTINGS_DESCRIPTION}>{t('settings.osUnlock.notSupported')}</p>
            ) : (
              <div style={{ maxWidth: '28rem', marginTop: '0.75rem' }}>
                <p className={SETTINGS_LABEL}>
                  {osUnlockUi.enabled
                    ? t('settings.osUnlock.enabledBadge')
                    : t('settings.osUnlock.disabledBadge')}
                </p>
                {osUnlockUi.enabled ? (
                  <Button
                    type="button"
                    variant="danger"
                    style={{ marginTop: '0.75rem' }}
                    disabled={isOsUnlockActionPending}
                    onClick={() => void handleDisableOsUnlock()}
                  >
                    {t('settings.osUnlock.disable')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    style={{ marginTop: '0.75rem' }}
                    disabled={isOsUnlockActionPending}
                    onClick={() => void handleEnableOsUnlock()}
                  >
                    {t('settings.osUnlock.enable')}
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : null}

        {isBackendSyncAvailable ? (
          <div className={SETTINGS_SECTION}>
            <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.sync.title')}</h3>
            <p className={SETTINGS_DESCRIPTION}>{t('settings.sync.description')}</p>
            <div className={SETTINGS_ITEM}>
              <div className={SETTINGS_ITEM_CONTENT}>
                <span className={SETTINGS_LABEL}>{t('settings.sync.configured')}</span>
                <p className={SETTINGS_DESCRIPTION}>
                  {syncStatus?.isConfigured
                    ? t('settings.sync.configuredYes')
                    : t('settings.sync.configuredNo')}
                </p>
              </div>
            </div>
            <div className={SETTINGS_ITEM}>
              <div className={SETTINGS_ITEM_CONTENT}>
                <span className={SETTINGS_LABEL}>{t('settings.sync.provider')}</span>
                <p className={SETTINGS_DESCRIPTION}>
                  {syncStatus?.provider ?? t('settings.sync.notAvailable')}
                </p>
              </div>
            </div>
            <div className={SETTINGS_ITEM}>
              <div className={SETTINGS_ITEM_CONTENT}>
                <span className={SETTINGS_LABEL}>{t('settings.sync.lastSyncAt')}</span>
                <p className={SETTINGS_DESCRIPTION}>
                  {formatSyncDateTime(syncStatus?.lastSyncAt ?? null)}
                </p>
              </div>
            </div>
            <div className={SETTINGS_ITEM}>
              <div className={SETTINGS_ITEM_CONTENT}>
                <span className={SETTINGS_LABEL}>{t('settings.sync.pendingChanges')}</span>
                <p className={SETTINGS_DESCRIPTION}>{syncStatus?.pendingChanges ?? 0}</p>
              </div>
            </div>
            <div className={SETTINGS_ITEM}>
              <div className={SETTINGS_ITEM_CONTENT}>
                <span className={SETTINGS_LABEL}>{t('settings.sync.state')}</span>
                <p className={SETTINGS_DESCRIPTION}>
                  {syncStatus?.state ?? t('settings.sync.notAvailable')}
                  {syncStatus?.errorMessage ? ` - ${syncStatus.errorMessage}` : ''}
                </p>
              </div>
            </div>
            {syncResultMessage && (
              <div className={SETTINGS_ITEM}>
                <div className={SETTINGS_ITEM_CONTENT}>
                  <span className={SETTINGS_LABEL}>{t('settings.sync.lastResult')}</span>
                  <p className={SETTINGS_DESCRIPTION}>{syncResultMessage}</p>
                </div>
              </div>
            )}
            {lastSyncResult?.success && (lastSyncResult.remainingPending ?? 0) > 0 && (
              <small
                style={{ color: 'var(--color-danger)', display: 'block', marginTop: '0.5rem' }}
              >
                ⚠️ {t('settings.sync.unresolvedPendingWarning')}
              </small>
            )}
            <div style={{ marginTop: '1rem', display: 'grid', gap: '0.75rem' }}>
              <label htmlFor="sync-endpoint-url" className={SETTINGS_LABEL}>
                {t('settings.sync.endpointUrl')}
              </label>
              <input
                id="sync-endpoint-url"
                type="url"
                className={FORM_CONTROL}
                value={syncConfigForm.endpointUrl}
                onChange={event => handleSyncFormChange('endpointUrl', event.target.value)}
                placeholder={t('settings.sync.endpointUrlPlaceholder')}
                aria-label={t('settings.sync.endpointUrl')}
              />
              <label htmlFor="sync-device-id" className={SETTINGS_LABEL}>
                {t('settings.sync.deviceId')}
              </label>
              <input
                id="sync-device-id"
                type="text"
                className={FORM_CONTROL}
                value={syncConfigForm.deviceId}
                onChange={event => handleSyncFormChange('deviceId', event.target.value)}
                placeholder={t('settings.sync.deviceIdPlaceholder')}
                aria-label={t('settings.sync.deviceId')}
              />
              <label htmlFor="sync-auth-token" className={SETTINGS_LABEL}>
                {t('settings.sync.authToken')}
              </label>
              <input
                id="sync-auth-token"
                type="password"
                className={FORM_CONTROL}
                value={syncConfigForm.authToken}
                onChange={event => handleSyncFormChange('authToken', event.target.value)}
                placeholder={t('settings.sync.authTokenPlaceholder')}
                aria-label={t('settings.sync.authToken')}
              />
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
              <Button
                type="button"
                variant="primary"
                onClick={handleSaveSyncConfig}
                disabled={isSyncActionLoading}
                aria-label={t('settings.sync.saveConfig')}
              >
                {t('settings.sync.saveConfig')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleTriggerSync}
                disabled={isSyncActionLoading || !syncStatus?.isConfigured}
                aria-label={t('settings.sync.triggerSync')}
              >
                {t('settings.sync.triggerSync')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleRefreshSyncStatus}
                disabled={isSyncStatusLoading || isSyncActionLoading}
                aria-label={t('settings.sync.refreshStatus')}
              >
                {t('settings.sync.refreshStatus')}
              </Button>
            </div>
          </div>
        ) : null}

        {/* Data Export/Import Section */}
        <div className={SETTINGS_SECTION}>
          <h3 className={SETTINGS_SECTION_TITLE}>{t('settings.data.title')}</h3>
          <p className={SETTINGS_DESCRIPTION}>{t('settings.data.description')}</p>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            <Button type="button" variant="secondary" onClick={handleExport}>
              📥 {t('settings.data.export')}
            </Button>
            <Button type="button" variant="secondary" onClick={handleImportClick}>
              📤 {t('settings.data.import')}
            </Button>
          </div>

          {/* Doctolib Import Section */}
          <div
            style={{
              marginTop: '2rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <h4 style={{ marginBottom: '0.5rem' }}>🔗 {t('settings.doctolib.title')}</h4>
            <p className={SETTINGS_DESCRIPTION} style={{ marginBottom: '1rem' }}>
              {t('settings.doctolib.description')}
            </p>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <Button type="button" variant="primary" onClick={handleDoctolibImportPatients}>
                👥 {t('settings.doctolib.importPatients')}
              </Button>
              <Button type="button" variant="primary" onClick={handleDoctolibImportAppointments}>
                📅 {t('settings.doctolib.importAppointments')}
              </Button>
            </div>
            <small style={{ color: 'var(--color-info)', display: 'block', marginTop: '0.5rem' }}>
              💡 {t('settings.doctolib.importOrderHint')}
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
