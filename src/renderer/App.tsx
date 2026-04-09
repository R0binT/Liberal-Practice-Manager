/* eslint-disable import/order -- App has ErrorBoundary and lazy imports interspersed */
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  Suspense,
  lazy,
  Component,
  ErrorInfo,
  ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';

import { ViewName } from '../shared/types/common';
import type { CommercialAccessSnapshot, Patient } from '../shared/types';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import appLogo from '../../assets/logo-square.png';
import { applyDarkModeToDocument } from '@/lib/dark-mode-dom';
import {
  canAccessView,
  COMMERCIAL_ACCESS_CHANGED_EVENT,
  readCommercialAccessSnapshot,
} from '@/lib/commercial-access';
import { getDrawerScrimSx, getMainContentSx, getSidebarSx, layoutSx } from '@/lib/layout-sx';
import i18n from './i18n/config';
import AuthView from './components/AuthView';
import EmailConfigView from './components/EmailConfigView';
import Navigation from './components/Navigation';
import { NotificationContainer } from './components/Notification';
import './styles/index.css';
// Error boundary component to catch lazy loading errors
class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box
          sx={{
            p: 4,
            textAlign: 'center',
            bgcolor: 'background.default',
            color: 'text.primary',
          }}
        >
          <Typography variant="h6" component="h2" sx={{ fontWeight: 600 }}>
            {i18n.t('common.loadingError')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {i18n.t('common.loadingErrorDescription')}
          </Typography>
          <Button
            type="button"
            variant="contained"
            color="primary"
            sx={{ mt: 2 }}
            onClick={() => window.location.reload()}
          >
            {i18n.t('common.reload')}
          </Button>
          {this.state.error && (
            <Box component="details" sx={{ mt: 2, textAlign: 'left' }}>
              <Typography component="summary" sx={{ cursor: 'pointer', color: 'primary.main' }}>
                {i18n.t('common.errorDetails')}
              </Typography>
              <Box
                component="pre"
                sx={{
                  mt: 1,
                  maxHeight: 192,
                  overflow: 'auto',
                  borderRadius: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  p: 1.5,
                  fontSize: '0.75rem',
                  color: 'text.primary',
                }}
              >
                {this.state.error.toString()}
              </Box>
            </Box>
          )}
        </Box>
      );
    }

    return this.props.children;
  }
}

// Import the most common views directly to ensure app renders
// This prevents white screen if lazy loading has issues
import PatientFormView from './components/PatientFormView';
import PatientsView from './components/PatientsView';
import PractitionerView from './components/PractitionerView';
import {
  readSessionIdleLockMinutes,
  SESSION_AUTO_LOCK_PREF_CHANGED,
  SESSION_LOCK_POLICY_CHANGED,
} from './config/session-auto-lock';
import { NotificationContext } from './contexts/NotificationContext';
import { useNotification } from './hooks/useNotification';

// Lazy load other view components for code splitting
// Add error handling for failed imports
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lazy views have different prop types; ComponentType<unknown> fails assignability
const lazyWithErrorHandling = (importFn: () => Promise<{ default: React.ComponentType<any> }>) => {
  return lazy(() =>
    importFn().catch((error: unknown) => {
      console.error('Failed to load component:', error);
      // Return a fallback component
      return {
        default: () => (
          <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'background.default' }}>
            <Typography color="text.secondary">{i18n.t('common.errorLoadingComponent')}</Typography>
            <Button
              type="button"
              variant="contained"
              color="primary"
              sx={{ mt: 2 }}
              onClick={() => window.location.reload()}
            >
              {i18n.t('common.reload')}
            </Button>
          </Box>
        ),
      };
    })
  );
};

const PatientDetailView = lazyWithErrorHandling(() => import('./components/PatientDetailView'));
const BillingView = lazyWithErrorHandling(() => import('./components/BillingView'));
const QuotesView = lazyWithErrorHandling(() => import('./components/QuotesView'));
const QuotesHistoryView = lazyWithErrorHandling(() => import('./components/QuotesHistoryView'));
const InvoiceHistoryView = lazyWithErrorHandling(() => import('./components/InvoiceHistoryView'));
const MonthlyRevenueView = lazyWithErrorHandling(() => import('./components/MonthlyRevenueView'));
const AppointmentsView = lazyWithErrorHandling(() => import('./components/AppointmentsView'));
const SettingsView = lazyWithErrorHandling(() => import('./components/SettingsView'));
const SecurityView = lazyWithErrorHandling(() => import('./components/SecurityView'));
const BackupRestoreView = lazyWithErrorHandling(() => import('./components/BackupRestoreView'));
const GdprView = lazyWithErrorHandling(() => import('./components/GdprView'));

// Loading fallback component
const ViewLoadingFallback = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'background.default' }}>
      <Typography color="text.secondary">{t('common.loading')}</Typography>
    </Box>
  );
};

/** Minimal state stored per history entry (~50 bytes) - browser manages the stack */
interface HistoryState {
  view: ViewName;
  viewingPatientId?: number | null;
}

type AuthStatus = Awaited<ReturnType<Window['electronAPI']['auth']['getStatus']>>;
const NARROW_VIEWPORT_BREAKPOINT = 960;
const APP_SIDEBAR_ID = 'app-sidebar-navigation';

function App() {
  const { t, i18n } = useTranslation();
  const [currentView, setCurrentView] = useState<ViewName>(ViewName.PATIENTS);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [viewingPatientId, setViewingPatientId] = useState<number | null>(null);
  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [showPatientEditModal, setShowPatientEditModal] = useState(false);
  const [refreshDetailKey, setRefreshDetailKey] = useState(0);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [isSessionLockDisabled, setIsSessionLockDisabled] = useState<boolean>(false);
  const [isViewportNarrow, setIsViewportNarrow] = useState<boolean>(
    () => window.innerWidth <= NARROW_VIEWPORT_BREAKPOINT
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [commercialAccess, setCommercialAccess] = useState<CommercialAccessSnapshot>(() =>
    readCommercialAccessSnapshot()
  );
  const showPatientEditModalRef = useRef(false);
  const { notifications, removeNotification, showNotification, showSuccess, showError, showInfo } =
    useNotification();

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await window.electronAPI.auth.getStatus();
      setAuthStatus(status);
    } catch (error) {
      console.error('Failed to read auth status:', error);
      setAuthStatus('uninitialized');
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await refreshAuthStatus();
    };
    void run();
  }, [refreshAuthStatus]);

  const refreshSessionLockDisabled = useCallback(async (): Promise<void> => {
    if (authStatus !== 'unlocked') {
      setIsSessionLockDisabled(false);
      return;
    }
    try {
      const disabled = await window.electronAPI.auth.isSessionLockDisabled();
      setIsSessionLockDisabled(disabled);
    } catch (error) {
      console.error('Failed to read session lock preference:', error);
      setIsSessionLockDisabled(false);
    }
  }, [authStatus]);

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
      await refreshAuthStatus();
    } catch (error) {
      console.error('Failed to lock session:', error);
      showError(t('auth.lockFailed'));
    }
  }, [refreshAuthStatus, showError, t]);

  const refreshAuthStatusRef = useRef(refreshAuthStatus);
  const showInfoRef = useRef(showInfo);
  const showErrorRef = useRef(showError);
  const tRef = useRef(t);

  useEffect(() => {
    refreshAuthStatusRef.current = refreshAuthStatus;
    showInfoRef.current = showInfo;
    showErrorRef.current = showError;
    tRef.current = t;
  }, [refreshAuthStatus, showInfo, showError, t]);

  useEffect(() => {
    const cleanup = window.electronAPI.onSessionLocked(() => {
      void refreshAuthStatusRef.current();
      showInfoRef.current(tRef.current('auth.autoLockedOs'));
    });
    return cleanup;
  }, []);

  useEffect(() => {
    const cleanup = window.electronAPI.onAuthStatusChanged(status => {
      if (status === 'uninitialized' || status === 'locked' || status === 'unlocked') {
        setAuthStatus(status);
      }
    });
    return cleanup;
  }, []);

  useEffect(() => {
    if (authStatus !== 'unlocked' || isSessionLockDisabled) {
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
            await refreshAuthStatusRef.current();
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
  }, [authStatus, isSessionLockDisabled]);

  useEffect(() => {
    showPatientEditModalRef.current = showPatientEditModal;
  }, [showPatientEditModal]);

  /** Sync nav state with History API for mouse back button (lightweight: ~50 bytes/entry) */
  const navigate = useCallback((view: ViewName, patientId?: number | null, replace = false) => {
    const state: HistoryState = { view, viewingPatientId: patientId ?? null };
    setCurrentView(view);
    setViewingPatientId(patientId ?? null);
    if (replace) {
      history.replaceState(state, '', window.location.href);
    } else {
      history.pushState(state, '', window.location.href);
    }
  }, []);

  /** Handle mouse back button / Alt+Left */
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (showPatientEditModalRef.current) {
        setShowPatientEditModal(false);
        setEditingPatientId(null);
        history.forward();
        return;
      }
      const state = event.state as HistoryState | null;
      if (state) {
        setCurrentView(state.view);
        setViewingPatientId(state.viewingPatientId ?? null);
      } else {
        setCurrentView(ViewName.PATIENTS);
        setViewingPatientId(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  /** Initial history entry (replace, don't push) */
  useEffect(() => {
    history.replaceState(
      { view: ViewName.PATIENTS, viewingPatientId: null } satisfies HistoryState,
      '',
      window.location.href
    );
  }, []);

  // Load and apply user preferences on startup
  useEffect(() => {
    // Load dark mode preference
    const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
    applyDarkModeToDocument(savedDarkMode);

    // Load and apply language preference
    const savedLanguage = localStorage.getItem('app-language') || 'fr';
    if (savedLanguage && i18n.language !== savedLanguage) {
      i18n.changeLanguage(savedLanguage);
    }
  }, [i18n]);

  const checkFirstTime = useCallback(async () => {
    try {
      const practitioner = await window.electronAPI.practitioner.get();
      if (practitioner && practitioner.name) {
        setCurrentView(ViewName.PATIENTS);
      }
    } catch (error) {
      console.error('Error checking practitioner:', error);
    }
  }, []);

  const loadPatientsInner = useCallback(async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
    }
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
      showError(t('patients.loadError'));
    }
  }, [t, showError]);

  // Load data on startup (async setState after await is intentional)
  useEffect(() => {
    const run = async () => {
      await loadPatientsInner();
      await checkFirstTime();
    };
    void run();
  }, [loadPatientsInner, checkFirstTime]);

  // After unlock, patient/practitioner IPC was blocked — refresh lists when we become unlocked.
  useEffect(() => {
    if (authStatus !== 'unlocked') {
      return;
    }
    const run = async () => {
      await loadPatientsInner();
      await checkFirstTime();
    };
    void run();
  }, [authStatus, loadPatientsInner, checkFirstTime]);

  // Re-load data when the database signals it's ready (e.g. after legacy JSON migration)
  useEffect(() => {
    const cleanup = window.electronAPI.onDbReady(() => {
      loadPatients();
    });
    return cleanup;
  }, [loadPatients]);

  const showView = useCallback((viewName: ViewName) => navigate(viewName, null), [navigate]);
  const canAccessCurrentView = canAccessView(commercialAccess, currentView);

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
    if (canAccessView(commercialAccess, currentView)) {
      return;
    }
    navigate(ViewName.PATIENTS, null, true);
  }, [commercialAccess, currentView, navigate]);

  useEffect(() => {
    const handleResize = (): void => {
      const nextIsNarrow = window.innerWidth <= NARROW_VIEWPORT_BREAKPOINT;
      setIsViewportNarrow(nextIsNarrow);
      if (!nextIsNarrow) {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isDrawerOpen) {
      return;
    }
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isDrawerOpen]);

  const handleOpenDrawer = useCallback((): void => setIsDrawerOpen(true), []);
  const handleCloseDrawer = useCallback((): void => setIsDrawerOpen(false), []);
  const handleNavigate = useCallback(
    (viewName: ViewName): void => {
      if (!canAccessView(commercialAccess, viewName)) {
        showInfo(t('commercialAccess.upgradeCtaDescription'));
        return;
      }
      showView(viewName);
      if (isViewportNarrow) {
        setIsDrawerOpen(false);
      }
    },
    [commercialAccess, isViewportNarrow, showInfo, showView, t]
  );

  return (
    <NotificationContext.Provider value={{ showNotification, showSuccess, showError, showInfo }}>
      {authStatus === null ? (
        <Box sx={layoutSx.authMain} role="status" aria-live="polite">
          <Box sx={layoutSx.authShell}>
            <Typography sx={layoutSx.authLoadingRow}>{t('common.loading')}</Typography>
          </Box>
        </Box>
      ) : authStatus !== 'unlocked' ? (
        <AuthView authStatus={authStatus} onAuthStatusChange={refreshAuthStatus} />
      ) : (
        <Box id="app" sx={layoutSx.appRoot}>
          {isViewportNarrow && (
            <Box
              component="button"
              type="button"
              onClick={handleCloseDrawer}
              aria-label={t('common.close')}
              aria-hidden={!isDrawerOpen}
              tabIndex={isDrawerOpen ? 0 : -1}
              sx={getDrawerScrimSx(isDrawerOpen)}
            />
          )}
          <Box
            component="aside"
            id={APP_SIDEBAR_ID}
            className="sidebar"
            aria-label={t('app.sidebar')}
            sx={getSidebarSx(isViewportNarrow, isDrawerOpen)}
          >
            <Box
              sx={{
                display: 'flex',
                width: '100%',
                flexShrink: 0,
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 2,
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                p: 2,
              }}
            >
              {isViewportNarrow && isDrawerOpen && (
                <Box
                  component="button"
                  type="button"
                  onClick={handleCloseDrawer}
                  aria-label={t('common.close')}
                  aria-controls={APP_SIDEBAR_ID}
                  aria-expanded={isDrawerOpen}
                  sx={{
                    display: 'inline-flex',
                    height: 40,
                    width: 40,
                    flexShrink: 0,
                    cursor: 'pointer',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '0.3rem',
                    borderRadius: 1,
                    border: '1px solid rgba(255,255,255,0.28)',
                    bgcolor: 'rgba(255,255,255,0.12)',
                    p: 1,
                    '&:focus-visible': {
                      outline: 'none',
                      boxShadow: theme => `0 0 0 2px ${theme.palette.primary.main}`,
                    },
                  }}
                >
                  <Box
                    component="span"
                    aria-hidden
                    sx={{
                      display: 'block',
                      height: 2,
                      width: '100%',
                      borderRadius: 0.5,
                      bgcolor: 'rgba(255,255,255,0.94)',
                      boxShadow:
                        '0 -5px 0 0 rgba(255,255,255,0.94), 0 5px 0 0 rgba(255,255,255,0.94)',
                    }}
                  />
                </Box>
              )}
              <Box
                sx={{
                  display: 'flex',
                  minWidth: 0,
                  alignItems: 'center',
                  flexDirection: 'column',
                  gap: 0.75,
                }}
              >
                <Box
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    borderRadius: 'var(--radius-lg)',
                    bgcolor: 'rgba(255,255,255,0.92)',
                    p: 0.5,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                  }}
                >
                  <Box
                    component="img"
                    src={appLogo}
                    alt=""
                    sx={{
                      width: 84,
                      height: 84,
                      display: 'block',
                      borderRadius: 'calc(var(--radius-lg) - 2px)',
                      objectFit: 'cover',
                    }}
                  />
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    minWidth: 0,
                    flexDirection: 'column',
                    gap: 0.5,
                    alignItems: 'center',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: 'var(--font-size-md)',
                      fontWeight: 600,
                      lineHeight: 1.25,
                      color: 'rgba(255,255,255,0.96)',
                      textAlign: 'center',
                    }}
                  >
                    {t('app.productName')}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 'var(--font-size-xs)',
                      lineHeight: 1.5,
                      color: 'rgba(255,255,255,0.65)',
                      textAlign: 'center',
                    }}
                  >
                    {t('app.tagline')}
                  </Typography>
                </Box>
              </Box>
            </Box>
            <Box sx={{ minHeight: 0, flex: 1, overflowY: 'auto' }}>
              <Navigation
                currentView={currentView}
                onNavigate={handleNavigate}
                canAccessView={view => canAccessView(commercialAccess, view)}
              />
            </Box>
            {!isSessionLockDisabled ? (
              <Box
                sx={{
                  flexShrink: 0,
                  borderTop: '1px solid rgba(255,255,255,0.1)',
                  px: 2,
                  py: 2,
                }}
              >
                <Button
                  type="button"
                  variant="text"
                  onClick={() => void handleLockSession()}
                  aria-label={t('auth.lockApp')}
                  sx={layoutSx.sidebarLockButton}
                >
                  {t('auth.lockApp')}
                </Button>
              </Box>
            ) : null}
          </Box>

          <Box
            component="main"
            id="main-content"
            tabIndex={-1}
            sx={getMainContentSx(isViewportNarrow, isDrawerOpen)}
          >
            {isViewportNarrow && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 2,
                  mx: { xs: 0, md: -3 },
                  mt: { xs: 0, md: -3 },
                  mb: { xs: 0, md: 2 },
                  px: { xs: 1.5, md: 3 },
                  py: { xs: 0.5, md: 2 },
                  borderBottom: { xs: 'none', md: '1px solid' },
                  borderColor: 'divider',
                  bgcolor: { xs: 'transparent', md: 'background.paper' },
                  pointerEvents: 'none',
                }}
              >
                <Box
                  component="button"
                  type="button"
                  onClick={handleOpenDrawer}
                  aria-label={t('app.sidebar')}
                  aria-controls={APP_SIDEBAR_ID}
                  aria-expanded={isDrawerOpen}
                  sx={{
                    position: 'fixed',
                    top: 12,
                    left: 12,
                    zIndex: 1301,
                    display: isDrawerOpen ? 'none' : 'inline-flex',
                    height: 40,
                    width: 40,
                    cursor: 'pointer',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '0.3rem',
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'var(--color-bg-tertiary)',
                    p: 1,
                    '&:focus-visible': {
                      outline: 'none',
                      boxShadow: theme => `0 0 0 2px ${theme.palette.primary.main}`,
                    },
                    pointerEvents: 'auto',
                  }}
                >
                  <Box
                    component="span"
                    aria-hidden
                    sx={{
                      display: 'block',
                      height: 2,
                      width: '100%',
                      borderRadius: 0.5,
                      bgcolor: 'text.primary',
                      boxShadow: theme =>
                        `0 -5px 0 0 ${theme.palette.text.primary}, 0 5px 0 0 ${theme.palette.text.primary}`,
                    }}
                  />
                  <Typography
                    component="span"
                    sx={{
                      position: 'absolute',
                      width: 1,
                      height: 1,
                      overflow: 'hidden',
                      clip: 'rect(0 0 0 0)',
                    }}
                  >
                    {t('app.sidebar')}
                  </Typography>
                </Box>
              </Box>
            )}
            <ErrorBoundary>
              <Suspense fallback={<ViewLoadingFallback />}>
                {!canAccessCurrentView && (
                  <Box sx={{ p: 3 }}>
                    <Typography variant="h6" component="h3" sx={{ fontWeight: 600 }}>
                      {t('commercialAccess.lockedTitle')}
                    </Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                      {t('commercialAccess.lockedDescription')}
                    </Typography>
                    <Button
                      type="button"
                      variant="contained"
                      sx={{ mt: 2 }}
                      onClick={() =>
                        showView(
                          canAccessView(commercialAccess, ViewName.SETTINGS)
                            ? ViewName.SETTINGS
                            : ViewName.PATIENTS
                        )
                      }
                    >
                      {t('commercialAccess.openSettings')}
                    </Button>
                  </Box>
                )}
                {canAccessCurrentView && currentView === ViewName.PATIENTS && (
                  <PatientsView
                    patients={patients}
                    onRefresh={loadPatients}
                    onNewPatient={() => {
                      setEditingPatientId(null);
                      setShowPatientEditModal(true);
                    }}
                    onViewPatient={id => navigate(ViewName.PATIENT_DETAIL, id)}
                    onEditPatient={id => {
                      setEditingPatientId(id);
                      setShowPatientEditModal(true);
                    }}
                  />
                )}

                {canAccessCurrentView && currentView === ViewName.PATIENT_DETAIL && (
                  <PatientDetailView
                    patientId={viewingPatientId}
                    refreshDetailKey={refreshDetailKey}
                    onBack={() => history.back()}
                    onEdit={(id: number) => {
                      setEditingPatientId(id);
                      setShowPatientEditModal(true);
                    }}
                  />
                )}

                {canAccessCurrentView && currentView === ViewName.APPOINTMENTS && (
                  <AppointmentsView />
                )}

                {canAccessCurrentView && currentView === ViewName.BILLING && (
                  <BillingView patients={patients} onRefreshPatients={loadPatients} />
                )}

                {canAccessCurrentView && currentView === ViewName.QUOTES && (
                  <QuotesView patients={patients} onRefreshPatients={loadPatients} />
                )}

                {canAccessCurrentView && currentView === ViewName.QUOTES_HISTORY && (
                  <QuotesHistoryView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {canAccessCurrentView && currentView === ViewName.INVOICE_HISTORY && (
                  <InvoiceHistoryView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {canAccessCurrentView && currentView === ViewName.MONTHLY_REVENUE && (
                  <MonthlyRevenueView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {canAccessCurrentView && currentView === ViewName.PRACTITIONER && (
                  <PractitionerView />
                )}

                {canAccessCurrentView && currentView === ViewName.EMAIL_CONFIG && (
                  <EmailConfigView />
                )}

                {canAccessCurrentView && currentView === ViewName.GDPR && <GdprView />}

                {canAccessCurrentView && currentView === ViewName.SETTINGS && (
                  <SettingsView onRefreshPatients={loadPatients} />
                )}
                {canAccessCurrentView && currentView === ViewName.SECURITY && (
                  <SecurityView onRefreshPatients={loadPatients} />
                )}
                {canAccessCurrentView && currentView === ViewName.BACKUP_RESTORE && (
                  <BackupRestoreView onRefreshPatients={loadPatients} />
                )}

                <PatientFormView
                  patientId={editingPatientId}
                  isOpen={showPatientEditModal}
                  onSave={() => {
                    loadPatients();
                    if (
                      currentView === ViewName.PATIENT_DETAIL &&
                      viewingPatientId === editingPatientId
                    ) {
                      setRefreshDetailKey(k => k + 1);
                    }
                    setShowPatientEditModal(false);
                    setEditingPatientId(null);
                  }}
                  onClose={() => {
                    setShowPatientEditModal(false);
                    setEditingPatientId(null);
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          </Box>
          <NotificationContainer notifications={notifications} onClose={removeNotification} />
        </Box>
      )}
    </NotificationContext.Provider>
  );
}

export default App;
