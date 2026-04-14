import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker, useMatch, useNavigate, type BlockerFunction } from 'react-router-dom';

import {
  readSessionIdleLockMinutes,
  SESSION_AUTO_LOCK_PREF_CHANGED,
  SESSION_LOCK_POLICY_CHANGED,
} from '@/config/session-auto-lock';
import { AppShellProvider, type AppShellContextValue } from '@/contexts/AppShellContext';
import { useNotification } from '@/hooks/useNotification';
import { triggerAuthRefresh } from '@/lib/auth-refresh-bridge';
import {
  canAccessView,
  COMMERCIAL_ACCESS_CHANGED_EVENT,
  readCommercialAccessSnapshot,
} from '@/lib/commercial-access';
import { PatientFormPortal } from '@/routes/feature-routes';
import { APP_ROUTES, pathForView } from '@/routes/path-utils';

import type { CommercialAccessSnapshot, Patient } from '../../shared/types';
import { ViewName } from '../../shared/types/common';

import { DashboardShell } from './dashboard-shell';

const NARROW_VIEWPORT_BREAKPOINT = 960;

export const AuthenticatedLayout: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [showPatientEditModal, setShowPatientEditModal] = useState(false);
  const [refreshDetailKey, setRefreshDetailKey] = useState(0);
  const [isSessionLockDisabled, setIsSessionLockDisabled] = useState<boolean>(false);
  const [isViewportNarrow, setIsViewportNarrow] = useState<boolean>(
    () => window.innerWidth <= NARROW_VIEWPORT_BREAKPOINT
  );
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [topBarActions, setTopBarActions] = useState<React.ReactNode>(null);
  const [commercialAccess, setCommercialAccess] = useState<CommercialAccessSnapshot>(() =>
    readCommercialAccessSnapshot()
  );
  const showPatientEditModalRef = useRef(false);
  const { showError, showInfo } = useNotification();

  const refreshSessionLockDisabled = useCallback(async (): Promise<void> => {
    try {
      const disabled = await window.electronAPI.auth.isSessionLockDisabled();
      setIsSessionLockDisabled(disabled);
    } catch (error) {
      console.error('Failed to read session lock preference:', error);
      setIsSessionLockDisabled(false);
    }
  }, []);

  useEffect(() => {
    void refreshSessionLockDisabled();
  }, [refreshSessionLockDisabled]);

  useEffect(() => {
    const onPolicyChanged = (): void => {
      void refreshSessionLockDisabled();
    };
    window.addEventListener(SESSION_LOCK_POLICY_CHANGED, onPolicyChanged);
    return () => window.removeEventListener(SESSION_LOCK_POLICY_CHANGED, onPolicyChanged);
  }, [refreshSessionLockDisabled]);

  const handleLockSession = useCallback(async () => {
    try {
      await window.electronAPI.auth.lock();
    } catch (error) {
      console.error('Failed to lock session:', error);
      showError(t('auth.lockFailed'));
    }
  }, [showError, t]);

  const showInfoRef = useRef(showInfo);
  const showErrorRef = useRef(showError);
  const tRef = useRef(t);

  useEffect(() => {
    showInfoRef.current = showInfo;
    showErrorRef.current = showError;
    tRef.current = t;
  }, [showInfo, showError, t]);

  useEffect(() => {
    const cleanup = window.electronAPI.onSessionLocked(() => {
      void triggerAuthRefresh();
      showInfoRef.current(tRef.current('auth.autoLockedOs'));
    });
    return cleanup;
  }, []);

  useEffect(() => {
    if (isSessionLockDisabled) {
      return;
    }
    const THROTTLE_MS = 1000;
    let throttleUntil = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const clearScheduledLock = (): void => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };
    const scheduleLockFromNow = (): void => {
      clearScheduledLock();
      const minutes = readSessionIdleLockMinutes();
      if (minutes <= 0) {
        return;
      }
      const delayMs = minutes * 60 * 1000;
      timeoutId = setTimeout(() => {
        timeoutId = null;
        void (async () => {
          try {
            await window.electronAPI.auth.lock();
            await triggerAuthRefresh();
            showInfoRef.current(tRef.current('auth.autoLockedIdle'));
          } catch (error) {
            console.error('Idle auto-lock failed:', error);
            showErrorRef.current(tRef.current('auth.idleLockFailed'));
          }
        })();
      }, delayMs);
    };
    const onActivity = (): void => {
      const now = Date.now();
      if (now < throttleUntil) {
        return;
      }
      throttleUntil = now + THROTTLE_MS;
      scheduleLockFromNow();
    };
    const onPrefChanged = (): void => {
      scheduleLockFromNow();
    };
    scheduleLockFromNow();
    window.addEventListener(SESSION_AUTO_LOCK_PREF_CHANGED, onPrefChanged);
    const activityOptions = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', onActivity, activityOptions);
    window.addEventListener('keydown', onActivity, activityOptions);
    window.addEventListener('wheel', onActivity, activityOptions);
    window.addEventListener('touchstart', onActivity, activityOptions);
    return () => {
      clearScheduledLock();
      window.removeEventListener(SESSION_AUTO_LOCK_PREF_CHANGED, onPrefChanged);
      window.removeEventListener('pointerdown', onActivity, activityOptions);
      window.removeEventListener('keydown', onActivity, activityOptions);
      window.removeEventListener('wheel', onActivity, activityOptions);
      window.removeEventListener('touchstart', onActivity, activityOptions);
    };
  }, [isSessionLockDisabled]);

  useEffect(() => {
    showPatientEditModalRef.current = showPatientEditModal;
  }, [showPatientEditModal]);

  const blocker = useBlocker(
    useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
      if (!showPatientEditModalRef.current) {
        return false;
      }
      return (
        currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search ||
        currentLocation.hash !== nextLocation.hash
      );
    }, [])
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return;
    }
    setShowPatientEditModal(false);
    setEditingPatientId(null);
    blocker.reset();
  }, [blocker]);

  const fetchAllPatients = useCallback(async (): Promise<Patient[]> => {
    const pageSize = 200;
    let page = 0;
    let totalCount = 0;
    const all: Patient[] = [];
    do {
      const pageResult = await window.electronAPI.patients.listPage({
        searchQuery: '',
        sortBy: 'lastname-asc',
        page,
        pageSize,
      });
      totalCount = pageResult.totalCount;
      all.push(...pageResult.patients);
      page += 1;
    } while (all.length < totalCount);
    return all;
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      const loadedPatients = await fetchAllPatients();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
      showError(t('patients.loadError'));
    }
  }, [fetchAllPatients, t, showError]);

  const checkFirstTime = useCallback(async () => {
    try {
      const practitioner = await window.electronAPI.practitioner.get();
      if (practitioner && practitioner.name) {
        navigate(APP_ROUTES.patients, { replace: true });
      }
    } catch (error) {
      console.error('Error checking practitioner:', error);
    }
  }, [navigate]);

  useEffect(() => {
    void checkFirstTime();
  }, [checkFirstTime]);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    const cleanup = window.electronAPI.onDbReady(() => {
      void loadPatients();
    });
    return cleanup;
  }, [loadPatients]);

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

  const detailMatch = useMatch({ path: '/patients/:patientId', end: true });
  const viewingPatientIdFromRoute = detailMatch?.params.patientId
    ? Number(detailMatch.params.patientId)
    : null;

  const navigateToPatientDetail = useCallback(
    (patientId: number) => {
      navigate(APP_ROUTES.patientDetail(patientId));
    },
    [navigate]
  );

  const navigateToView = useCallback(
    (view: ViewName) => {
      if (!canAccessView(commercialAccess, view)) {
        showInfo(t('commercialAccess.upgradeCtaDescription'));
        return;
      }
      navigate(pathForView(view));
      if (isViewportNarrow) {
        setIsMobileDrawerOpen(false);
      }
    },
    [commercialAccess, isViewportNarrow, navigate, showInfo, t]
  );

  const openPatientModal = useCallback((patientId: number | null) => {
    setEditingPatientId(patientId);
    setShowPatientEditModal(true);
  }, []);

  const closePatientModal = useCallback(() => {
    setShowPatientEditModal(false);
    setEditingPatientId(null);
  }, []);

  const onPatientFormSaved = useCallback(() => {
    loadPatients();
    const onDetail =
      viewingPatientIdFromRoute !== null &&
      Number.isFinite(viewingPatientIdFromRoute) &&
      editingPatientId === viewingPatientIdFromRoute;
    if (onDetail) {
      setRefreshDetailKey(k => k + 1);
    }
    setShowPatientEditModal(false);
    setEditingPatientId(null);
  }, [editingPatientId, loadPatients, viewingPatientIdFromRoute]);

  useEffect(() => {
    const handleResize = (): void => {
      const nextIsNarrow = window.innerWidth <= NARROW_VIEWPORT_BREAKPOINT;
      setIsViewportNarrow(nextIsNarrow);
      if (!nextIsNarrow) {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isMobileDrawerOpen) {
      return;
    }
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isMobileDrawerOpen]);

  const shellValue: AppShellContextValue = useMemo(
    () => ({
      patients,
      loadPatients,
      commercialAccess,
      navigateToView,
      navigateToPatientDetail,
      openPatientModal,
      closePatientModal,
      onPatientFormSaved,
      patientModalOpen: showPatientEditModal,
      editingPatientId,
      refreshDetailKey,
      handleLockSession,
      isSessionLockDisabled,
      isViewportNarrow,
      isMobileDrawerOpen,
      setMobileDrawerOpen: setIsMobileDrawerOpen,
      topBarActions,
      setTopBarActions,
    }),
    [
      patients,
      loadPatients,
      commercialAccess,
      navigateToView,
      navigateToPatientDetail,
      openPatientModal,
      closePatientModal,
      onPatientFormSaved,
      showPatientEditModal,
      editingPatientId,
      refreshDetailKey,
      handleLockSession,
      isSessionLockDisabled,
      isViewportNarrow,
      isMobileDrawerOpen,
      topBarActions,
    ]
  );

  return (
    <AppShellProvider value={shellValue}>
      <DashboardShell />
      <PatientFormPortal />
    </AppShellProvider>
  );
};
