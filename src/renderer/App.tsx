import React, { useState, useEffect, useCallback, useRef, Suspense, lazy, Component, ErrorInfo, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ViewName } from '../shared/types';
import type { Patient } from '../shared/types';

import LockScreen from './components/LockScreen';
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
        <div style={{ padding: '2rem', textAlign: 'center' }}>
          <h2>Loading error</h2>
          <p>An error occurred while loading the application.</p>
          <button onClick={() => window.location.reload()}>Reload</button>
          {this.state.error && (
            <details style={{ marginTop: '1rem', textAlign: 'left' }}>
              <summary>Error details</summary>
              <pre style={{ fontSize: '0.8rem', overflow: 'auto' }}>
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
import PractitionerView from './components/PractitionerView'; // First-time setup view
import { NotificationContext } from './contexts/NotificationContext';
import { useNotification } from './hooks/useNotification';

// Lazy load other view components for code splitting
// Add error handling for failed imports
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lazy views have different prop types
const lazyWithErrorHandling = (importFn: () => Promise<{ default: React.ComponentType<any> }>) => {
  return lazy(() =>
    importFn().catch((error: unknown) => {
      console.error('Failed to load component:', error);
      // Return a fallback component
      return {
        default: () => (
          <div style={{ padding: '2rem', textAlign: 'center' }}>
            <p>Error loading component</p>
            <button onClick={() => window.location.reload()}>Reload</button>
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
const ViewLoadingFallback = () => (
  <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
);

const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes

function App() {
  const { t, i18n } = useTranslation();
  const [isLocked, setIsLocked] = useState(true);
  const [currentView, setCurrentView] = useState<ViewName>(ViewName.PATIENTS);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [viewingPatientId, setViewingPatientId] = useState<number | null>(null);
  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [showPatientEditModal, setShowPatientEditModal] = useState(false);
  const [refreshDetailKey, setRefreshDetailKey] = useState(0);
  const { notifications, removeNotification, showNotification, showSuccess, showError, showInfo } =
    useNotification();
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Inactivity auto-lock ---
  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
    }
    if (!isLocked) {
      inactivityTimerRef.current = setTimeout(() => {
        window.electronAPI.auth.lock();
        setIsLocked(true);
      }, INACTIVITY_TIMEOUT_MS);
    }
  }, [isLocked]);

  useEffect(() => {
    const events = ['mousedown', 'keydown', 'mousemove', 'touchstart', 'scroll'];
    const handler = () => resetInactivityTimer();
    events.forEach(e => window.addEventListener(e, handler, { passive: true }));
    resetInactivityTimer();
    return () => {
      events.forEach(e => window.removeEventListener(e, handler));
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    };
  }, [resetInactivityTimer]);

  // Listen for auth:lock event from main process
  useEffect(() => {
    const cleanup = window.electronAPI.onAuthLock(() => {
      setIsLocked(true);
    });
    return cleanup;
  }, []);

  const handleUnlock = useCallback(() => {
    setIsLocked(false);
    // Load data after unlock
    loadPatientsInner();
    checkFirstTime();
  }, []);

  // Load and apply user preferences on startup (works even when locked)
  useEffect(() => {
    // Load dark mode preference
    const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
    if (savedDarkMode) {
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
    }

    // Load and apply language preference
    const savedLanguage = localStorage.getItem('app-language') || 'en';
    if (savedLanguage && i18n.language !== savedLanguage) {
      i18n.changeLanguage(savedLanguage);
    }
  }, [i18n]);

  const checkFirstTime = async () => {
    try {
      const practitioner = await window.electronAPI.practitioner.get();
      if (practitioner && practitioner.name) {
        setCurrentView(ViewName.PATIENTS);
      }
    } catch (error) {
      console.error('Error checking practitioner:', error);
    }
  };

  const loadPatientsInner = async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
    }
  };

  const loadPatients = async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
      showError(t('patients.loadError'));
    }
  };

  // Re-load data when the database signals it's ready (e.g. after legacy JSON migration)
  useEffect(() => {
    const cleanup = window.electronAPI.onDbReady(() => {
      if (!isLocked) {
        loadPatients();
      }
    });
    return cleanup;
  }, [isLocked]);

  const showView = (viewName: ViewName) => {
    setCurrentView(viewName);
  };

  // Show lock screen when locked
  if (isLocked) {
    return (
      <NotificationContext.Provider value={{ showNotification, showSuccess, showError, showInfo }}>
        <LockScreen onUnlock={handleUnlock} />
        <NotificationContainer notifications={notifications} onClose={removeNotification} />
      </NotificationContext.Provider>
    );
  }

  return (
    <NotificationContext.Provider value={{ showNotification, showSuccess, showError, showInfo }}>
      <div id="app">
        <aside className="sidebar">
          <Navigation currentView={currentView} onNavigate={showView} />
        </aside>

        <main>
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
                  onViewPatient={id => {
                    setViewingPatientId(id);
                    setCurrentView(ViewName.PATIENT_DETAIL);
                  }}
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
                  onBack={() => setCurrentView(ViewName.PATIENTS)}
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
                  onViewPatient={(id: number) => {
                    setViewingPatientId(id);
                    setCurrentView(ViewName.PATIENT_DETAIL);
                  }}
                />
              )}

              {currentView === ViewName.INVOICE_HISTORY && (
                <InvoiceHistoryView
                  onViewPatient={(id: number) => {
                    setViewingPatientId(id);
                    setCurrentView(ViewName.PATIENT_DETAIL);
                  }}
                />
              )}

              {currentView === ViewName.MONTHLY_REVENUE && (
                <MonthlyRevenueView
                  onViewPatient={(id: number) => {
                    setViewingPatientId(id);
                    setCurrentView(ViewName.PATIENT_DETAIL);
                  }}
                />
              )}

              {currentView === ViewName.PRACTITIONER && <PractitionerView />}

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
    </NotificationContext.Provider>
  );
}

export default App;
