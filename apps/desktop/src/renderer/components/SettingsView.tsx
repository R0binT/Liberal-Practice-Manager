import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  changeAppPassword,
  disableOsUnlock,
  enableOsUnlock,
  getOsUnlockState,
  getUnlockKeyFormat,
  isSessionLockDisabled,
  migrateToAppPassword,
  type UnlockKeyFormat,
} from '@/application-client/auth-client';
import { deleteBillingSession } from '@/application-client/billing-client';
import {
  chooseInvoiceFolder,
  getInvoiceFolder,
  importAppData,
  importInvoiceFolder,
} from '@/application-client/data-client';
import {
  cleanupDoctolibImport,
  importDoctolibAppointments,
  importDoctolibPatients,
  keepMissingDoctolibAppointments,
  processDoctolibPatient,
} from '@/application-client/doctolib-client';
import { getSyncStatus, saveSyncConfig, triggerSync } from '@/application-client/sync-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { SettingsDataBackupSection } from '@/components/settings/SettingsDataBackupSection';
import {
  activateLicense,
  canAccessFeature,
  COMMERCIAL_ACCESS_CHANGED_EVENT,
  getCommercialAccessStorageKey,
  readCommercialAccessSnapshot,
  startCheckout,
  verifyLicense,
  writeCommercialAccessSnapshot,
} from '@/lib/commercial-access';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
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
  SESSION_LOCK_POLICY_CHANGED,
  writeSessionIdleLockMinutes,
  type SessionIdleLockMinutes,
} from '../config/session-auto-lock';
import { useNotificationContext } from '../contexts/NotificationContext';
import { applyDarkModeToDocument } from '../lib/dark-mode-dom';

import AppointmentsMissingFromImportModal from './AppointmentsMissingFromImportModal';
import PatientMergeModal from './PatientMergeModal';
import { ConfirmDialog, FormSelect } from './shared';
import Modal from './shared/Modal';
import ProBadge from './shared/ProBadge';

interface SettingsViewProps {
  onRefreshPatients?: () => void;
  mode?: 'general' | 'security' | 'backup';
}

const SettingsView: React.FC<SettingsViewProps> = ({ onRefreshPatients, mode = 'general' }) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  // Rollout flag for backend sync settings while Sync 1.0 is progressively delivered.
  const isBackendSyncAvailable = import.meta.env.VITE_ENABLE_BACKEND_SYNC === '1';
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
  const [invoiceFolderPath, setInvoiceFolderPath] = useState<string | null>(null);
  const [isInvoiceFolderBusy, setIsInvoiceFolderBusy] = useState(false);
  const [importMatches, setImportMatches] = useState<PatientImportMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [importStats, setImportStats] = useState({ imported: 0, updated: 0 });
  const [missingAppointments, setMissingAppointments] = useState<MissingAppointmentFromImport[]>(
    []
  );
  const [showMissingAppointmentsModal, setShowMissingAppointmentsModal] = useState(false);
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupConfirmText, setCleanupConfirmText] = useState('');
  const [isCleanupLoading, setIsCleanupLoading] = useState(false);
  const [cleanupOptions, setCleanupOptions] = useState({
    deletePatients: true,
    deleteAppointments: true,
    deleteInvoices: true,
    deleteQuotes: true,
  });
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
  const [isSessionLockDisabledPref, setIsSessionLockDisabledPref] = useState<boolean>(false);
  const [isAppPasswordLoading, setIsAppPasswordLoading] = useState<boolean>(true);
  const [migratePassword, setMigratePassword] = useState('');
  const [migratePasswordConfirm, setMigratePasswordConfirm] = useState('');
  const [changePassword, setChangePassword] = useState('');
  const [changePasswordConfirm, setChangePasswordConfirm] = useState('');
  const [appPasswordFormError, setAppPasswordFormError] = useState('');
  const [commercialAccess, setCommercialAccess] = useState(() => readCommercialAccessSnapshot());
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [licenseEmailInput, setLicenseEmailInput] = useState('');
  const [isLicenseBusy, setIsLicenseBusy] = useState(false);
  const canAccessIntegrations = canAccessFeature(
    commercialAccess,
    CommercialFeatureKey.ADVANCED_SYNC
  );
  const isDevelopmentBuild = import.meta.env.DEV;
  const isCommercialPreviewAllowed = isDevelopmentBuild;
  const showGeneralSections = mode === 'general';
  const showSecuritySections = mode === 'security';
  const showBackupSections = mode === 'backup';

  useEffect(() => {
    const handleStorage = (): void => {
      setCommercialAccess(readCommercialAccessSnapshot());
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(COMMERCIAL_ACCESS_CHANGED_EVENT, handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(COMMERCIAL_ACCESS_CHANGED_EVENT, handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!showBackupSections) {
      return;
    }
    let cancelled = false;
    void getInvoiceFolder()
      .then(result => {
        if (!cancelled && result.success) {
          setInvoiceFolderPath(result.folderPath ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInvoiceFolderPath(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showBackupSections]);

  const handleSetCommercialPreviewTier = (tier: 'free' | 'pro'): void => {
    if (!isCommercialPreviewAllowed) {
      return;
    }
    if (tier === 'free') {
      writeCommercialAccessSnapshot({
        tier: CommercialTier.FREE,
        paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
        isEnforcementEnabled: true,
        entitledFeatures: [
          CommercialFeatureKey.CORE_PATIENTS,
          CommercialFeatureKey.CORE_APPOINTMENTS,
        ],
      });
      setCommercialAccess(readCommercialAccessSnapshot());
      return;
    }

    writeCommercialAccessSnapshot({
      tier: CommercialTier.PRO,
      paymentModel: CommercialPaymentModel.NOT_CONFIGURED,
      isEnforcementEnabled: false,
      entitledFeatures: Object.values(CommercialFeatureKey),
    });
    setCommercialAccess(readCommercialAccessSnapshot());
  };

  const handleStartCheckout = async (): Promise<void> => {
    if (!licenseEmailInput.trim()) {
      showError('Email is required');
      return;
    }
    setIsLicenseBusy(true);
    try {
      const checkout = await startCheckout(licenseEmailInput.trim());
      window.open(checkout.url, '_blank', 'noopener,noreferrer');
      showSuccess('Checkout opened in browser');
    } catch (error) {
      console.error('Failed to start checkout:', error);
      showError('Unable to create checkout session');
    } finally {
      setIsLicenseBusy(false);
    }
  };

  const handleActivateLicense = async (): Promise<void> => {
    if (!licenseKeyInput.trim()) {
      showError('License key is required');
      return;
    }
    setIsLicenseBusy(true);
    try {
      const snapshot = await activateLicense(licenseKeyInput.trim());
      setCommercialAccess(snapshot);
      showSuccess('Pro license activated');
    } catch (error) {
      console.error('Failed to activate license:', error);
      showError('Activation failed');
    } finally {
      setIsLicenseBusy(false);
    }
  };

  const handleVerifyLicense = async (): Promise<void> => {
    setIsLicenseBusy(true);
    try {
      const snapshot = await verifyLicense();
      if (!snapshot) {
        showError('No active license token found');
        return;
      }
      setCommercialAccess(snapshot);
      showSuccess('License verified');
    } catch (error) {
      console.error('Failed to verify license:', error);
      showError('Verification failed');
    } finally {
      setIsLicenseBusy(false);
    }
  };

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
      const [format, sessionLockDisabled] = await Promise.all([
        getUnlockKeyFormat(),
        isSessionLockDisabled(),
      ]);
      setUnlockKeyFormat(format);
      setIsSessionLockDisabledPref(sessionLockDisabled);
    } catch (error) {
      console.error('getUnlockKeyFormat:', error);
      showError(t('settings.appPassword.loadError'));
      setUnlockKeyFormat(null);
      setIsSessionLockDisabledPref(false);
    } finally {
      setIsAppPasswordLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void refreshUnlockKeyFormat();
  }, [refreshUnlockKeyFormat]);

  const refreshOsUnlockUi = useCallback(async (): Promise<void> => {
    try {
      const state = await getOsUnlockState();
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
      await enableOsUnlock();
      showSuccess(t('settings.osUnlock.enableSuccess'));
      await refreshOsUnlockUi();
      window.dispatchEvent(new CustomEvent(SESSION_LOCK_POLICY_CHANGED));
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
      await disableOsUnlock();
      showSuccess(t('settings.osUnlock.disableSuccess'));
      await refreshOsUnlockUi();
      await refreshUnlockKeyFormat();
      window.dispatchEvent(new CustomEvent(SESSION_LOCK_POLICY_CHANGED));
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
      await migrateToAppPassword(migratePassword);
      setMigratePassword('');
      setMigratePasswordConfirm('');
      showSuccess(t('settings.appPassword.migrateSuccess'));
      await refreshUnlockKeyFormat();
      window.dispatchEvent(new CustomEvent(SESSION_LOCK_POLICY_CHANGED));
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
      await changeAppPassword(changePassword);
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
    const unresolvedConflicts = result.unresolvedConflicts ?? 0;
    if (remainingPending > 0 || unresolvedConflicts > 0) {
      return t('settings.sync.resultWithPendingWarning', {
        pushed: pushedChanges,
        pulled: pulledChanges,
        remaining: remainingPending,
        conflicts: unresolvedConflicts,
      });
    }
    return t('settings.sync.resultSuccess', {
      pushed: pushedChanges,
      pulled: pulledChanges,
      remaining: remainingPending,
      conflicts: unresolvedConflicts,
    });
  };

  const formatSyncStateLabel = (state: SyncStatus['state'] | undefined): string => {
    if (state == null) {
      return t('settings.sync.notAvailable');
    }
    return t(`settings.sync.stateValues.${state}`);
  };

  const handleRefreshSyncStatus = useCallback(async () => {
    if (!isBackendSyncAvailable || !canAccessIntegrations) {
      return;
    }
    setIsSyncStatusLoading(true);
    try {
      const status = await getSyncStatus();
      setSyncStatus(status);
    } catch (error) {
      console.error('Error refreshing sync status:', error);
      showError(t('settings.sync.refreshError', { error: t('settings.import.unknownError') }));
    } finally {
      setIsSyncStatusLoading(false);
    }
  }, [canAccessIntegrations, isBackendSyncAvailable, showError, t]);

  useEffect(() => {
    void handleRefreshSyncStatus();
  }, [handleRefreshSyncStatus]);

  const handleSaveSyncConfig = async () => {
    if (!isBackendSyncAvailable) {
      return;
    }
    if (!canAccessIntegrations) {
      showError(t('commercialAccess.lockedDescription'));
      return;
    }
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
      const status = await saveSyncConfig(config);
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
    if (!isBackendSyncAvailable) {
      return;
    }
    if (!canAccessIntegrations) {
      showError(t('commercialAccess.lockedDescription'));
      return;
    }
    setIsSyncActionLoading(true);
    try {
      const result = await triggerSync();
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

  const handleImportClick = () => {
    setShowImportConfirm(true);
  };

  const handleChooseInvoiceFolder = async () => {
    setIsInvoiceFolderBusy(true);
    try {
      const result = await chooseInvoiceFolder();
      if (result.cancelled) {
        return;
      }
      if (!result.success || !result.folderPath) {
        showError(
          t('settings.data.invoiceFolder.error', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
        return;
      }
      setInvoiceFolderPath(result.folderPath);
      showSuccess(t('settings.data.invoiceFolder.chooseSuccess', { path: result.folderPath }));
    } catch (error) {
      console.error('Error choosing invoice folder:', error);
      showError(
        t('settings.data.invoiceFolder.error', { error: t('settings.import.unknownError') })
      );
    } finally {
      setIsInvoiceFolderBusy(false);
    }
  };

  const handleImportInvoiceFolder = async () => {
    setIsInvoiceFolderBusy(true);
    try {
      const result = await importInvoiceFolder();
      if (!result.success) {
        showError(
          t('settings.data.invoiceFolder.error', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
        return;
      }
      const created = result.createdCount ?? 0;
      const skipped = result.skippedExistingCount ?? 0;
      const unreadable = result.unreadableFileNames ?? [];
      const summary =
        created > 0
          ? t('settings.data.invoiceFolder.importCreated', { created, skipped })
          : t('settings.data.invoiceFolder.importNone', { skipped });
      const unreadableNote =
        unreadable.length > 0
          ? ` ${t('settings.data.invoiceFolder.importUnreadable', { names: unreadable.join(', ') })}`
          : '';
      if (created === 0 && unreadable.length > 0) {
        showError(`${summary}${unreadableNote}`);
        return;
      }
      showSuccess(`${summary}${unreadableNote}`);
    } catch (error) {
      console.error('Error importing invoices from folder:', error);
      showError(
        t('settings.data.invoiceFolder.error', { error: t('settings.import.unknownError') })
      );
    } finally {
      setIsInvoiceFolderBusy(false);
    }
  };

  const handleImportConfirm = async () => {
    setShowImportConfirm(false);
    try {
      const result = await importAppData();
      if (result.cancelled) {
        return;
      }
      if (result.success) {
        showSuccess(t('settings.data.importSuccess'));
        onRefreshPatients?.();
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
    if (!canAccessIntegrations) {
      showError(t('commercialAccess.lockedDescription'));
      return;
    }
    try {
      const result = await importDoctolibPatients();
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
      const result = await processDoctolibPatient(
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
      const result = await processDoctolibPatient(match.importedPatient, null, false);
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

    const result = await processDoctolibPatient(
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
    if (!canAccessIntegrations) {
      showError(t('commercialAccess.lockedDescription'));
      return;
    }
    try {
      const result = await importDoctolibAppointments();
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
          message += ` ${t('settings.import.errorCount', { count: result.errors })}`;
        }
        if (result.skipped && result.skipped > 0) {
          message += ` ${t('settings.import.appointmentsSkippedNoPatient', { skipped: result.skipped })}`;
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

  const handleMissingAppointmentsConfirm = async (decision: {
    idsToDelete: readonly number[];
    idsToKeep: readonly number[];
  }) => {
    try {
      if (decision.idsToKeep.length > 0) {
        const keptResult = await keepMissingDoctolibAppointments(decision.idsToKeep);
        if (!keptResult.success) {
          showError(
            t('settings.data.importError', {
              error: keptResult.error || t('settings.import.unknownError'),
            })
          );
          return;
        }
      }
      const failedIds: number[] = [];
      for (const rawId of decision.idsToDelete) {
        const id = typeof rawId === 'number' ? rawId : Number(rawId);
        if (!Number.isFinite(id)) {
          failedIds.push(rawId as number);
          continue;
        }
        const deleted = await deleteBillingSession(id);
        if (deleted !== true) {
          failedIds.push(id);
        }
      }
      if (failedIds.length > 0) {
        showError(
          t('settings.import.missingAppointments.deleteFailed', { count: failedIds.length })
        );
        return;
      }
      if (decision.idsToDelete.length > 0) {
        showSuccess(
          t('settings.import.missingAppointments.deletedSuccess', {
            count: decision.idsToDelete.length,
          })
        );
      } else if (decision.idsToKeep.length > 0) {
        showSuccess(
          t('settings.import.missingAppointments.keptSuccess', {
            count: decision.idsToKeep.length,
          })
        );
      }
      setMissingAppointments([]);
      setShowMissingAppointmentsModal(false);
    } catch (error) {
      console.error('Error deleting missing appointments:', error);
      showError(t('settings.data.importError', { error: t('settings.import.unknownError') }));
    }
  };

  const handleMissingAppointmentsClose = () => {
    setMissingAppointments([]);
    setShowMissingAppointmentsModal(false);
  };

  const handleCleanupClick = () => {
    setShowCleanupModal(true);
    setCleanupConfirmText('');
    setCleanupOptions({
      deletePatients: true,
      deleteAppointments: true,
      deleteInvoices: true,
      deleteQuotes: true,
    });
  };

  const handleCleanupOptionChange = (
    option: keyof typeof cleanupOptions,
    checked: boolean
  ): void => {
    setCleanupOptions(previous => {
      if (option === 'deletePatients') {
        return {
          ...previous,
          deletePatients: checked,
          deleteAppointments: checked ? true : previous.deleteAppointments,
        };
      }
      if (option === 'deleteAppointments' && previous.deletePatients) {
        return previous;
      }
      return { ...previous, [option]: checked };
    });
  };

  const isAnyCleanupOptionSelected =
    cleanupOptions.deletePatients ||
    cleanupOptions.deleteAppointments ||
    cleanupOptions.deleteInvoices ||
    cleanupOptions.deleteQuotes;

  // Locale-aware confirmation keyword ("SUPPRIMER" in French, "DELETE" in English).
  const cleanupConfirmKeyword = t('settings.doctolib.cleanup.confirmKeyword');

  const handleCleanupConfirm = async () => {
    if (cleanupConfirmText !== cleanupConfirmKeyword) {
      showError(t('settings.doctolib.cleanup.confirmTextError'));
      return;
    }

    if (!isAnyCleanupOptionSelected) {
      showError(t('settings.doctolib.cleanup.noSelectionError'));
      return;
    }

    setIsCleanupLoading(true);
    try {
      const result = await cleanupDoctolibImport(cleanupOptions);
      if (result.success) {
        const deletedItems: string[] = [];
        if (result.deletedPatients > 0) {
          deletedItems.push(`${result.deletedPatients} ${t('settings.doctolib.cleanup.patients')}`);
        }
        if (result.deletedAppointments > 0) {
          deletedItems.push(
            `${result.deletedAppointments} ${t('settings.doctolib.cleanup.appointments')}`
          );
        }
        if (result.deletedInvoices > 0) {
          deletedItems.push(`${result.deletedInvoices} ${t('settings.doctolib.cleanup.invoices')}`);
        }
        if (result.deletedQuotes > 0) {
          deletedItems.push(`${result.deletedQuotes} ${t('settings.doctolib.cleanup.quotes')}`);
        }

        if (deletedItems.length > 0) {
          showSuccess(
            t('settings.doctolib.cleanup.successItems', { items: deletedItems.join(', ') })
          );
        } else {
          showSuccess(t('settings.doctolib.cleanup.nothingToDelete'));
        }

        setShowCleanupModal(false);
        setCleanupConfirmText('');
        if (onRefreshPatients) {
          onRefreshPatients();
        }
      } else {
        showError(
          t('settings.doctolib.cleanup.error', {
            error: result.error || t('settings.import.unknownError'),
          })
        );
      }
    } catch (error) {
      console.error('Error during cleanup:', error);
      showError(t('settings.doctolib.cleanup.error', { error: t('settings.import.unknownError') }));
    } finally {
      setIsCleanupLoading(false);
    }
  };

  const handleCleanupCancel = () => {
    setShowCleanupModal(false);
    setCleanupConfirmText('');
  };

  return (
    <FeaturePageLayout>
      <Box sx={layoutSx.settingsContainer}>
        {showGeneralSections && (
          <>
            {/* Appearance Section */}
            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                {t('settings.appearance.title')}
              </Typography>
              <Box sx={layoutSx.settingsItem}>
                <Box sx={layoutSx.settingsItemContent}>
                  <Typography
                    component="label"
                    htmlFor="dark-mode-toggle"
                    sx={layoutSx.settingsLabel}
                  >
                    {t('settings.appearance.darkMode')}
                  </Typography>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('settings.appearance.darkModeDescription')}
                  </Typography>
                </Box>
                <Box sx={layoutSx.settingsItemControl}>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      id="dark-mode-toggle"
                      checked={darkMode}
                      onChange={e => handleDarkModeToggle(e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </Box>
              </Box>
            </Box>

            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                {t('commercialAccess.title')}
              </Typography>
              <Typography component="p" sx={layoutSx.settingsDescription}>
                {t('commercialAccess.description')}
              </Typography>
              <Box sx={layoutSx.settingsItem}>
                <Box sx={layoutSx.settingsItemContent}>
                  <Typography component="span" sx={layoutSx.settingsLabel}>
                    {t('commercialAccess.currentTier')}
                  </Typography>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {commercialAccess.tier}
                  </Typography>
                </Box>
              </Box>
              <Box sx={layoutSx.settingsItem}>
                <Box sx={layoutSx.settingsItemContent}>
                  <Typography component="span" sx={layoutSx.settingsLabel}>
                    {t('commercialAccess.paymentModel')}
                  </Typography>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {commercialAccess.paymentModel}
                  </Typography>
                </Box>
              </Box>
              {isCommercialPreviewAllowed ? (
                <>
                  <Typography component="p" sx={{ ...layoutSx.settingsDescription, mt: 1 }}>
                    {t('commercialAccess.futureNote', { key: getCommercialAccessStorageKey() })}
                  </Typography>
                  <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 0.5 }]}>
                    <Button
                      type="button"
                      variant={
                        commercialAccess.tier === CommercialTier.FREE ? 'contained' : 'outlined'
                      }
                      color="primary"
                      size="small"
                      onClick={() => handleSetCommercialPreviewTier('free')}
                    >
                      {t('commercialAccess.previewAsFree', { defaultValue: 'Preview as Free' })}
                    </Button>
                    <Button
                      type="button"
                      variant={
                        commercialAccess.tier === CommercialTier.PRO ? 'contained' : 'outlined'
                      }
                      color="primary"
                      size="small"
                      onClick={() => handleSetCommercialPreviewTier('pro')}
                    >
                      {t('commercialAccess.previewAsPro', { defaultValue: 'Preview as Pro' })}
                    </Button>
                  </Box>
                </>
              ) : null}
              <Box sx={{ mt: 1, display: 'grid', gap: 1.5 }}>
                <TextField
                  id="commercial-license-email"
                  label="Billing email"
                  value={licenseEmailInput}
                  onChange={event => setLicenseEmailInput(event.target.value)}
                  size="small"
                />
                <Button
                  type="button"
                  variant="outlined"
                  onClick={() => void handleStartCheckout()}
                  disabled={isLicenseBusy}
                >
                  Start Pro Checkout
                </Button>
                <TextField
                  id="commercial-license-key"
                  label="License key"
                  value={licenseKeyInput}
                  onChange={event => setLicenseKeyInput(event.target.value)}
                  size="small"
                />
                <Box sx={pageLayoutSx.filterControlsToolbar}>
                  <Button
                    type="button"
                    variant="contained"
                    onClick={() => void handleActivateLicense()}
                    disabled={isLicenseBusy}
                  >
                    Activate key
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={() => void handleVerifyLicense()}
                    disabled={isLicenseBusy}
                  >
                    Verify license
                  </Button>
                </Box>
              </Box>
            </Box>

            {/* Language Section */}
            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                {t('settings.language.title')}
              </Typography>
              <Box sx={{ width: '100%', maxWidth: 320 }}>
                <Typography component="label" htmlFor="language-select" sx={layoutSx.settingsLabel}>
                  {t('settings.language.select')}
                </Typography>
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
              </Box>
            </Box>
          </>
        )}

        {showSecuritySections && (
          <>
            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                {t('settings.appPassword.title')}
              </Typography>
              <Typography component="p" sx={layoutSx.settingsDescription}>
                {t('settings.appPassword.description')}
              </Typography>
              {isAppPasswordLoading ? (
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('common.loading')}
                </Typography>
              ) : unlockKeyFormat === 'legacy' ? (
                <>
                  <Typography component="p" sx={layoutSx.settingsLabel}>
                    {isSessionLockDisabledPref
                      ? t('settings.appPassword.optionalBadge')
                      : t('settings.appPassword.legacyBadge')}
                  </Typography>
                  {isSessionLockDisabledPref ? (
                    <Typography component="p" sx={{ ...layoutSx.settingsDescription, mt: 1 }}>
                      {t('settings.appPassword.optionalDescription')}
                    </Typography>
                  ) : null}
                  <Typography component="h4" sx={{ ...layoutSx.settingsLabel, mt: 2 }}>
                    {isSessionLockDisabledPref
                      ? t('settings.appPassword.optionalMigrateTitle')
                      : t('settings.appPassword.migrateTitle')}
                  </Typography>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {isSessionLockDisabledPref
                      ? t('settings.appPassword.optionalMigrateDescription')
                      : t('settings.appPassword.migrateDescription')}
                  </Typography>
                  <Box sx={{ maxWidth: '30rem', mt: 1.5 }}>
                    <Box sx={layoutSx.formGroup}>
                      <TextField
                        id="settings-migrate-app-password"
                        name="settings-migrate-app-password"
                        type="password"
                        autoComplete="new-password"
                        label={t('settings.appPassword.migratePassword')}
                        value={migratePassword}
                        onChange={event => setMigratePassword(event.target.value)}
                        fullWidth
                        variant="outlined"
                        margin="none"
                        size="small"
                      />
                    </Box>
                    <Box sx={layoutSx.formGroup}>
                      <TextField
                        id="settings-migrate-app-password-confirm"
                        name="settings-migrate-app-password-confirm"
                        type="password"
                        autoComplete="new-password"
                        label={t('settings.appPassword.migratePasswordConfirm')}
                        value={migratePasswordConfirm}
                        onChange={event => setMigratePasswordConfirm(event.target.value)}
                        fullWidth
                        variant="outlined"
                        margin="none"
                        size="small"
                      />
                    </Box>
                    {appPasswordFormError ? (
                      <Typography component="p" sx={layoutSx.formErrorText} role="alert">
                        {appPasswordFormError}
                      </Typography>
                    ) : null}
                    <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 1.5 }]}>
                      <Button
                        type="button"
                        variant="contained"
                        color="primary"
                        onClick={() => void handleMigrateAppPassword()}
                      >
                        {t('settings.appPassword.migrateSubmit')}
                      </Button>
                    </Box>
                  </Box>
                </>
              ) : unlockKeyFormat === 'password' ? (
                <>
                  <Typography component="p" sx={layoutSx.settingsLabel}>
                    {t('settings.appPassword.passwordBadge')}
                  </Typography>
                  <Typography component="h4" sx={{ ...layoutSx.settingsLabel, mt: 2 }}>
                    {t('settings.appPassword.changeTitle')}
                  </Typography>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('settings.appPassword.changeDescription')}
                  </Typography>
                  <Box sx={{ maxWidth: '30rem', mt: 1.5 }}>
                    <Box sx={layoutSx.formGroup}>
                      <TextField
                        id="settings-change-app-password"
                        name="settings-change-app-password"
                        type="password"
                        autoComplete="new-password"
                        label={t('settings.appPassword.changePassword')}
                        value={changePassword}
                        onChange={event => setChangePassword(event.target.value)}
                        fullWidth
                        variant="outlined"
                        margin="none"
                        size="small"
                      />
                    </Box>
                    <Box sx={layoutSx.formGroup}>
                      <TextField
                        id="settings-change-app-password-confirm"
                        name="settings-change-app-password-confirm"
                        type="password"
                        autoComplete="new-password"
                        label={t('settings.appPassword.changePasswordConfirm')}
                        value={changePasswordConfirm}
                        onChange={event => setChangePasswordConfirm(event.target.value)}
                        fullWidth
                        variant="outlined"
                        margin="none"
                        size="small"
                      />
                    </Box>
                    {appPasswordFormError ? (
                      <Typography component="p" sx={layoutSx.formErrorText} role="alert">
                        {appPasswordFormError}
                      </Typography>
                    ) : null}
                    <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 1.5 }]}>
                      <Button
                        type="button"
                        variant="contained"
                        color="primary"
                        onClick={() => void handleChangeAppPassword()}
                      >
                        {t('settings.appPassword.changeSubmit')}
                      </Button>
                    </Box>
                  </Box>
                </>
              ) : (
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('settings.appPassword.loadError')}
                </Typography>
              )}
            </Box>

            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                {t('settings.sessionLock.title')}
              </Typography>
              {isSessionLockDisabledPref ? (
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('settings.sessionLock.optionalModeNote')}
                </Typography>
              ) : (
                <>
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('settings.sessionLock.description')}
                  </Typography>
                  <Box sx={{ width: '100%', maxWidth: 340 }}>
                    <Typography
                      component="label"
                      htmlFor="session-idle-lock-select"
                      sx={layoutSx.settingsLabel}
                    >
                      {t('settings.sessionLock.idleLabel')}
                    </Typography>
                    <Typography component="p" sx={{ ...layoutSx.settingsDescription, mb: 1 }}>
                      {t('settings.sessionLock.idleHint')}
                    </Typography>
                    <FormSelect
                      id="session-idle-lock-select"
                      name="session-idle-lock-minutes"
                      value={String(idleLockMinutes)}
                      onChange={event => handleIdleLockChange(event.target.value)}
                      options={idleLockSelectOptions}
                      aria-label={t('settings.sessionLock.idleSelectAria')}
                    />
                  </Box>
                </>
              )}
            </Box>

            {!isAppPasswordLoading &&
            (unlockKeyFormat === 'legacy' || unlockKeyFormat === 'password') ? (
              <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
                <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                  {t('settings.osUnlock.title')}
                </Typography>
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('settings.osUnlock.description')}
                </Typography>
                {osUnlockUi === null ? (
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('common.loading')}
                  </Typography>
                ) : !osUnlockUi.supported ? (
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('settings.osUnlock.notSupported')}
                  </Typography>
                ) : (
                  <Box sx={{ maxWidth: '30rem', mt: 1.5 }}>
                    <Typography component="p" sx={layoutSx.settingsLabel}>
                      {osUnlockUi.enabled
                        ? t('settings.osUnlock.enabledBadge')
                        : t('settings.osUnlock.disabledBadge')}
                    </Typography>
                    <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 1.5 }]}>
                      {osUnlockUi.enabled ? (
                        <Button
                          type="button"
                          variant="contained"
                          color="error"
                          disabled={isOsUnlockActionPending}
                          onClick={() => void handleDisableOsUnlock()}
                        >
                          {t('settings.osUnlock.disable')}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="contained"
                          color="primary"
                          disabled={isOsUnlockActionPending}
                          onClick={() => void handleEnableOsUnlock()}
                        >
                          {t('settings.osUnlock.enable')}
                        </Button>
                      )}
                    </Box>
                  </Box>
                )}
              </Box>
            ) : null}
          </>
        )}

        {showBackupSections && (
          <>
            {isBackendSyncAvailable ? (
              <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
                <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                  {t('settings.sync.title')}
                </Typography>
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('settings.sync.description')}
                </Typography>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.configured')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.isConfigured
                        ? t('settings.sync.configuredYes')
                        : t('settings.sync.configuredNo')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.provider')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.provider ?? t('settings.sync.notAvailable')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.configSource')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.configSource === 'stored'
                        ? t('settings.sync.configSourceStored')
                        : syncStatus?.configSource === 'env'
                          ? t('settings.sync.configSourceEnv')
                          : t('settings.sync.configSourceNone')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.lastSyncAt')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {formatSyncDateTime(syncStatus?.lastSyncAt ?? null)}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.lastSuccessAt')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {formatSyncDateTime(syncStatus?.lastSuccessAt ?? null)}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.lastFailureAt')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {formatSyncDateTime(syncStatus?.lastFailureAt ?? null)}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.pendingChanges')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.pendingChanges ?? 0}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.unresolvedConflicts')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.unresolvedConflicts ?? 0}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.protocolVersion')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {syncStatus?.negotiatedProtocolVersion ?? t('settings.sync.notAvailable')}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={layoutSx.settingsItem}>
                  <Box sx={layoutSx.settingsItemContent}>
                    <Typography component="span" sx={layoutSx.settingsLabel}>
                      {t('settings.sync.state')}
                    </Typography>
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {formatSyncStateLabel(syncStatus?.state)}
                      {syncStatus?.errorMessage ? ` - ${syncStatus.errorMessage}` : ''}
                    </Typography>
                  </Box>
                </Box>
                {syncResultMessage && (
                  <Box sx={layoutSx.settingsItem}>
                    <Box sx={layoutSx.settingsItemContent}>
                      <Typography component="span" sx={layoutSx.settingsLabel}>
                        {t('settings.sync.lastResult')}
                      </Typography>
                      <Typography component="p" sx={layoutSx.settingsDescription}>
                        {syncResultMessage}
                      </Typography>
                    </Box>
                  </Box>
                )}
                {lastSyncResult?.success && (lastSyncResult.remainingPending ?? 0) > 0 && (
                  <Typography
                    component="span"
                    variant="caption"
                    color="error"
                    sx={{ display: 'block', mt: 1 }}
                  >
                    ⚠️ {t('settings.sync.unresolvedPendingWarning')}
                  </Typography>
                )}
                <Box sx={{ mt: 2, display: 'grid', gap: 1.5 }}>
                  <Typography
                    component="label"
                    htmlFor="sync-endpoint-url"
                    sx={layoutSx.settingsLabel}
                  >
                    {t('settings.sync.endpointUrl')}
                  </Typography>
                  <Box
                    component="input"
                    id="sync-endpoint-url"
                    type="url"
                    sx={layoutSx.formControl}
                    value={syncConfigForm.endpointUrl}
                    onChange={event => handleSyncFormChange('endpointUrl', event.target.value)}
                    placeholder={t('settings.sync.endpointUrlPlaceholder')}
                    aria-label={t('settings.sync.endpointUrl')}
                  />
                  <Typography
                    component="label"
                    htmlFor="sync-device-id"
                    sx={layoutSx.settingsLabel}
                  >
                    {t('settings.sync.deviceId')}
                  </Typography>
                  <Box
                    component="input"
                    id="sync-device-id"
                    type="text"
                    sx={layoutSx.formControl}
                    value={syncConfigForm.deviceId}
                    onChange={event => handleSyncFormChange('deviceId', event.target.value)}
                    placeholder={t('settings.sync.deviceIdPlaceholder')}
                    aria-label={t('settings.sync.deviceId')}
                  />
                  <Typography
                    component="label"
                    htmlFor="sync-auth-token"
                    sx={layoutSx.settingsLabel}
                  >
                    {t('settings.sync.authToken')}
                  </Typography>
                  <Box
                    component="input"
                    id="sync-auth-token"
                    type="password"
                    sx={layoutSx.formControl}
                    value={syncConfigForm.authToken}
                    onChange={event => handleSyncFormChange('authToken', event.target.value)}
                    placeholder={t('settings.sync.authTokenPlaceholder')}
                    aria-label={t('settings.sync.authToken')}
                  />
                </Box>
                <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 2 }]}>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    onClick={handleSaveSyncConfig}
                    disabled={isSyncActionLoading}
                    aria-label={t('settings.sync.saveConfig')}
                  >
                    {t('settings.sync.saveConfig')}
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    onClick={handleTriggerSync}
                    disabled={isSyncActionLoading || !syncStatus?.isConfigured}
                    aria-label={t('settings.sync.triggerSync')}
                  >
                    {t('settings.sync.triggerSync')}
                  </Button>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    onClick={handleRefreshSyncStatus}
                    disabled={isSyncStatusLoading || isSyncActionLoading}
                    aria-label={t('settings.sync.refreshStatus')}
                  >
                    {t('settings.sync.refreshStatus')}
                  </Button>
                </Box>
              </Box>
            ) : (
              <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
                <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
                  {t('settings.sync.title')}
                </Typography>
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('settings.sync.disabledDescription')}
                </Typography>
                {isDevelopmentBuild ? (
                  <Typography component="p" sx={layoutSx.settingsDescription}>
                    {t('settings.sync.disabledDescriptionDevHint')}
                  </Typography>
                ) : null}
              </Box>
            )}

            <SettingsDataBackupSection
              onImportClick={handleImportClick}
              onImportSuccess={() => onRefreshPatients?.()}
            />

            <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
              <Box
                sx={{
                  pt: 2,
                }}
              >
                <Typography component="h4" sx={{ mb: 1 }}>
                  {t('settings.data.invoiceFolder.title')}
                </Typography>
                <Typography component="p" sx={{ ...layoutSx.settingsDescription, mb: 2 }}>
                  {t('settings.data.invoiceFolder.description')}
                </Typography>
                <Typography
                  component="p"
                  sx={{ ...layoutSx.settingsDescription, mb: 2, wordBreak: 'break-all' }}
                >
                  {invoiceFolderPath ?? t('settings.data.invoiceFolder.empty')}
                </Typography>
                <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 1.5 }]}>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    onClick={handleChooseInvoiceFolder}
                    disabled={isInvoiceFolderBusy}
                    aria-label={t('settings.data.invoiceFolder.choose')}
                  >
                    {t('settings.data.invoiceFolder.choose')}
                  </Button>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    onClick={handleImportInvoiceFolder}
                    disabled={isInvoiceFolderBusy || !invoiceFolderPath}
                    aria-label={t('settings.data.invoiceFolder.import')}
                  >
                    {t('settings.data.invoiceFolder.import')}
                  </Button>
                </Box>
              </Box>

              {/* Doctolib Import Section */}
              <Box
                sx={{
                  mt: 4,
                  pt: 2,
                  borderTop: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography component="h4" sx={{ mb: 1 }}>
                  🔗 {t('settings.doctolib.title')}
                </Typography>
                <Typography component="p" sx={{ ...layoutSx.settingsDescription, mb: 2 }}>
                  {t('settings.doctolib.description')}
                </Typography>
                {!canAccessIntegrations && (
                  <Box sx={{ mt: 1 }}>
                    <ProBadge size="default" sx={{ mb: 0.75 }} />
                    <Typography component="p" sx={layoutSx.settingsDescription}>
                      {t('commercialAccess.lockedDescription')}
                    </Typography>
                  </Box>
                )}
                <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 1.5 }]}>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    onClick={handleDoctolibImportPatients}
                    disabled={!canAccessIntegrations}
                  >
                    👥 {t('settings.doctolib.importPatients')}
                    {!canAccessIntegrations ? <ProBadge size="compact" sx={{ ml: 0.75 }} /> : null}
                  </Button>
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    onClick={handleDoctolibImportAppointments}
                    disabled={!canAccessIntegrations}
                  >
                    📅 {t('settings.doctolib.importAppointments')}
                    {!canAccessIntegrations ? <ProBadge size="compact" sx={{ ml: 0.75 }} /> : null}
                  </Button>
                </Box>
                <Typography
                  component="span"
                  variant="caption"
                  sx={{ display: 'block', mt: 1, color: 'info.main' }}
                >
                  💡 {t('settings.doctolib.importOrderHint')}
                </Typography>

                {/* Cleanup Section */}
                <Box
                  sx={{
                    mt: 3,
                    pt: 2,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography component="h5" sx={{ mb: 1, color: 'error.main' }}>
                    🗑️ {t('settings.doctolib.cleanup.title')}
                  </Typography>
                  <Typography component="p" sx={{ ...layoutSx.settingsDescription, mb: 1 }}>
                    {t('settings.doctolib.cleanup.description')}
                  </Typography>
                  <Typography
                    component="span"
                    variant="caption"
                    color="error"
                    sx={{ display: 'block', mb: 1.5 }}
                  >
                    ⚠️ {t('settings.doctolib.cleanup.warning')}
                  </Typography>
                  <Button
                    type="button"
                    variant="outlined"
                    color="error"
                    onClick={handleCleanupClick}
                    disabled={isCleanupLoading}
                  >
                    🗑️ {t('settings.doctolib.cleanup.button')}
                  </Button>
                </Box>
              </Box>
              <Typography
                component="span"
                variant="caption"
                color="error"
                sx={{ display: 'block', mt: 1 }}
              >
                ⚠️ {t('settings.data.importWarning')}
              </Typography>
            </Box>
          </>
        )}
      </Box>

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

      {/* Cleanup Modal with selective options */}
      <Modal
        isOpen={showCleanupModal}
        onClose={handleCleanupCancel}
        title={t('settings.doctolib.cleanup.modalTitle')}
        maxWidth="550px"
        footer={
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', width: '100%' }}>
            <Button variant="outlined" color="secondary" onClick={handleCleanupCancel}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={() => void handleCleanupConfirm()}
              disabled={
                isCleanupLoading ||
                cleanupConfirmText !== cleanupConfirmKeyword ||
                !isAnyCleanupOptionSelected
              }
            >
              {isCleanupLoading
                ? t('common.loading')
                : t('settings.doctolib.cleanup.confirmButton')}
            </Button>
          </Box>
        }
      >
        <Typography
          component="p"
          sx={{ mb: 2, color: 'error.main', fontWeight: 'bold' }}
          role="alert"
        >
          ⚠️ {t('settings.doctolib.cleanup.modalWarning')}
        </Typography>

        <Typography component="p" sx={{ mb: 2 }}>
          {t('settings.doctolib.cleanup.selectDescription')}
        </Typography>
        <Typography component="p" sx={{ mb: 2 }}>
          {t('settings.doctolib.cleanup.preservesPractitioner')}
        </Typography>

        <Box sx={{ mb: 3, pl: 1 }}>
          <Box sx={{ mb: 1 }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cleanupOptions.deletePatients}
                onChange={event =>
                  handleCleanupOptionChange('deletePatients', event.target.checked)
                }
                disabled={isCleanupLoading}
                style={{ marginRight: '8px', width: '18px', height: '18px' }}
              />
              <Typography component="span">
                👥 {t('settings.doctolib.cleanup.optionPatients')}
              </Typography>
            </label>
            <Typography
              variant="caption"
              sx={{ pl: 3.5, display: 'block', color: 'text.secondary' }}
            >
              {t('settings.doctolib.cleanup.optionPatientsHint')}
            </Typography>
          </Box>

          <Box sx={{ mb: 1 }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cleanupOptions.deleteAppointments}
                onChange={event =>
                  handleCleanupOptionChange('deleteAppointments', event.target.checked)
                }
                disabled={isCleanupLoading || cleanupOptions.deletePatients}
                style={{ marginRight: '8px', width: '18px', height: '18px' }}
              />
              <Typography component="span">
                📅 {t('settings.doctolib.cleanup.optionAppointments')}
              </Typography>
            </label>
            <Typography
              variant="caption"
              sx={{ pl: 3.5, display: 'block', color: 'text.secondary' }}
            >
              {t('settings.doctolib.cleanup.optionAppointmentsHint')}
            </Typography>
          </Box>

          <Box sx={{ mb: 1 }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cleanupOptions.deleteInvoices}
                onChange={event =>
                  handleCleanupOptionChange('deleteInvoices', event.target.checked)
                }
                disabled={isCleanupLoading}
                style={{ marginRight: '8px', width: '18px', height: '18px' }}
              />
              <Typography component="span">
                🧾 {t('settings.doctolib.cleanup.optionInvoices')}
              </Typography>
            </label>
            <Typography
              variant="caption"
              sx={{ pl: 3.5, display: 'block', color: 'text.secondary' }}
            >
              {t('settings.doctolib.cleanup.optionInvoicesHint')}
            </Typography>
          </Box>

          <Box sx={{ mb: 1 }}>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cleanupOptions.deleteQuotes}
                onChange={event => handleCleanupOptionChange('deleteQuotes', event.target.checked)}
                disabled={isCleanupLoading}
                style={{ marginRight: '8px', width: '18px', height: '18px' }}
              />
              <Typography component="span">
                📄 {t('settings.doctolib.cleanup.optionQuotes')}
              </Typography>
            </label>
            <Typography
              variant="caption"
              sx={{ pl: 3.5, display: 'block', color: 'text.secondary' }}
            >
              {t('settings.doctolib.cleanup.optionQuotesHint')}
            </Typography>
          </Box>
        </Box>

        <Typography component="p" sx={{ mb: 1.5, fontWeight: 'medium' }}>
          {t('settings.doctolib.cleanup.confirmInstruction')}
        </Typography>

        <TextField
          fullWidth
          size="small"
          label={t('settings.doctolib.cleanup.confirmLabel')}
          placeholder={cleanupConfirmKeyword}
          value={cleanupConfirmText}
          onChange={e => setCleanupConfirmText(e.target.value)}
          error={cleanupConfirmText !== '' && cleanupConfirmText !== cleanupConfirmKeyword}
          helperText={
            cleanupConfirmText !== '' && cleanupConfirmText !== cleanupConfirmKeyword
              ? t('settings.doctolib.cleanup.confirmHelper')
              : ''
          }
          disabled={isCleanupLoading}
        />
      </Modal>
    </FeaturePageLayout>
  );
};

export default SettingsView;
