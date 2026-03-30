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

import { ViewName } from '../shared/types';
import type { Patient } from '../shared/types';

import { Button } from '@/components/ui/button';
import { applyDarkModeToDocument } from '@/lib/dark-mode-dom';
import { AUTH_LOADING_ROW, AUTH_MAIN, AUTH_SHELL } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import { Button as SharedButton } from './components/shared';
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
        <div className="text-foreground bg-background p-8 text-center">
          <h2 className="text-xl font-semibold">{i18n.t('common.loadingError')}</h2>
          <p className="mt-2 text-muted">{i18n.t('common.loadingErrorDescription')}</p>
          <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
            {i18n.t('common.reload')}
          </Button>
          {this.state.error && (
            <details className="mt-4 text-left">
              <summary className="cursor-pointer text-primary">
                {i18n.t('common.errorDetails')}
              </summary>
              <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-border bg-card p-3 text-xs text-card-foreground">
                {this.state.error.toString()}
              </pre>
            </details>
          )}
        </div>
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
          <div className="text-foreground bg-background p-8 text-center">
            <p className="text-muted">{i18n.t('common.errorLoadingComponent')}</p>
            <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
              {i18n.t('common.reload')}
            </Button>
          </div>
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
const GdprView = lazyWithErrorHandling(() => import('./components/GdprView'));

// Loading fallback component
const ViewLoadingFallback = () => {
  const { t } = useTranslation();
  return (
    <div className="text-foreground bg-background p-8 text-center text-muted">
      {t('common.loading')}
    </div>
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
  const [isViewportNarrow, setIsViewportNarrow] = useState<boolean>(
    () => window.innerWidth <= NARROW_VIEWPORT_BREAKPOINT
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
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
    if (authStatus !== 'unlocked') {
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
  }, [authStatus]);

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
    const savedLanguage = localStorage.getItem('app-language') || 'en';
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

  // Load data on startup (defer to avoid set-state-in-effect rule; async setState is safe)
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
      showView(viewName);
      if (isViewportNarrow) {
        setIsDrawerOpen(false);
      }
    },
    [isViewportNarrow, showView]
  );

  return (
    <NotificationContext.Provider value={{ showNotification, showSuccess, showError, showInfo }}>
      {authStatus === null ? (
        <div className={AUTH_MAIN} role="status" aria-live="polite">
          <div className={AUTH_SHELL}>
            <p className={AUTH_LOADING_ROW}>{t('common.loading')}</p>
          </div>
        </div>
      ) : authStatus !== 'unlocked' ? (
        <AuthView authStatus={authStatus} onAuthStatusChange={refreshAuthStatus} />
      ) : (
        <div id="app" className="flex h-screen w-full min-h-0 flex-row overflow-hidden">
          {isViewportNarrow && (
            <button
              type="button"
              className={cn(
                'fixed inset-0 z-[calc(var(--z-fixed)-1)] m-0 cursor-pointer border-0 bg-[var(--color-bg-overlay)] p-0',
                'transition-opacity motion-reduce:transition-none',
                isDrawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
              )}
              onClick={handleCloseDrawer}
              aria-label={t('common.close')}
              aria-hidden={!isDrawerOpen}
              tabIndex={isDrawerOpen ? 0 : -1}
            />
          )}
          <aside
            id={APP_SIDEBAR_ID}
            className={cn(
              'sidebar',
              'flex min-h-0 flex-col overflow-hidden bg-[var(--color-bg-header)] text-[var(--color-text-inverse)]',
              'w-[var(--sidebar-width)] min-w-[var(--sidebar-width)]',
              'shadow-[2px_0_12px_rgba(0,0,0,0.12)]',
              isViewportNarrow && [
                'fixed left-0 top-0 z-[var(--z-fixed)] h-[100dvh] max-h-screen',
                'w-[min(var(--sidebar-width),88vw)] min-w-0 max-w-[20rem]',
                'transition-transform duration-200 ease-out motion-reduce:transition-none',
                isDrawerOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full shadow-none',
                isDrawerOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none',
              ]
            )}
            aria-label={t('app.sidebar')}
          >
            <div className="flex w-full shrink-0 flex-row items-center gap-[var(--spacing-md)] border-b border-white/10 p-[var(--spacing-lg)]">
              <div
                className="h-10 w-10 shrink-0 rounded-[var(--radius-lg)] bg-gradient-to-br from-[var(--color-primary-light)] to-[var(--color-primary)] shadow-[0_2px_8px_rgba(0,0,0,0.25)]"
                aria-hidden
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[var(--font-size-md)] font-semibold leading-tight text-white/[0.96]">
                  {t('app.productName')}
                </span>
                <span className="text-[var(--font-size-xs)] leading-normal text-white/65">
                  {t('app.tagline')}
                </span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Navigation currentView={currentView} onNavigate={handleNavigate} />
            </div>
            <div className="shrink-0 border-t border-white/10 px-[var(--spacing-lg)] py-[var(--spacing-md)]">
              <SharedButton
                type="button"
                variant="sidebarLock"
                onClick={() => void handleLockSession()}
                aria-label={t('auth.lockApp')}
              >
                {t('auth.lockApp')}
              </SharedButton>
            </div>
          </aside>

          <main
            id="main-content"
            className={cn(
              'flex min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overflow-y-auto p-[var(--spacing-md)] md:p-[var(--spacing-xl)]',
              'scroll-smooth motion-reduce:scroll-auto',
              'bg-[radial-gradient(ellipse_85%_45%_at_50%_-15%,rgba(52,152,219,0.07),transparent),var(--color-bg-secondary)]',
              'dark:bg-[radial-gradient(ellipse_85%_45%_at_50%_-15%,rgba(0,163,196,0.14),transparent),var(--color-bg-secondary)]',
              'focus:outline-none focus-visible:outline focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-4',
              isViewportNarrow && isDrawerOpen && 'touch-none overflow-hidden'
            )}
            tabIndex={-1}
          >
            {isViewportNarrow && (
              <div
                className={cn(
                  'flex flex-row items-center gap-4',
                  '-mx-[var(--spacing-xl)] -mt-[var(--spacing-xl)] mb-[var(--spacing-lg)]',
                  'px-[var(--spacing-xl)] py-[var(--spacing-md)]',
                  'border-b border-border bg-card'
                )}
              >
                <button
                  type="button"
                  className={cn(
                    'inline-flex h-11 w-11 cursor-pointer flex-col justify-center gap-[0.3rem]',
                    'rounded-md border border-border bg-[var(--color-bg-tertiary)] p-2',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-color)]',
                    'focus-visible:ring-offset-2 focus-visible:ring-offset-background'
                  )}
                  onClick={handleOpenDrawer}
                  aria-label={t('app.sidebar')}
                  aria-controls={APP_SIDEBAR_ID}
                  aria-expanded={isDrawerOpen}
                >
                  <span
                    className="block h-0.5 w-full rounded-sm bg-foreground shadow-[0_-5px_0_0_var(--color-text-primary),0_5px_0_0_var(--color-text-primary)]"
                    aria-hidden
                  />
                  <span className="sr-only">{t('app.sidebar')}</span>
                </button>
              </div>
            )}
            <ErrorBoundary>
              <Suspense fallback={<ViewLoadingFallback />}>
                {currentView === ViewName.PATIENTS && (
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

                {currentView === ViewName.PATIENT_DETAIL && (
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

                {currentView === ViewName.APPOINTMENTS && <AppointmentsView />}

                {currentView === ViewName.BILLING && (
                  <BillingView patients={patients} onRefreshPatients={loadPatients} />
                )}

                {currentView === ViewName.QUOTES && (
                  <QuotesView patients={patients} onRefreshPatients={loadPatients} />
                )}

                {currentView === ViewName.QUOTES_HISTORY && (
                  <QuotesHistoryView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {currentView === ViewName.INVOICE_HISTORY && (
                  <InvoiceHistoryView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {currentView === ViewName.MONTHLY_REVENUE && (
                  <MonthlyRevenueView
                    onViewPatient={(id: number) => navigate(ViewName.PATIENT_DETAIL, id)}
                  />
                )}

                {currentView === ViewName.PRACTITIONER && <PractitionerView />}

                {currentView === ViewName.EMAIL_CONFIG && <EmailConfigView />}

                {currentView === ViewName.GDPR && <GdprView />}

                {currentView === ViewName.SETTINGS && (
                  <SettingsView onRefreshPatients={loadPatients} />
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
          </main>
          <NotificationContainer notifications={notifications} onClose={removeNotification} />
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export default App;
