import React, { useState, useEffect, Suspense, lazy, Component, ErrorInfo, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ViewName } from '../shared/types';
import type { Patient } from '../shared/types';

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

// Loading fallback component
const ViewLoadingFallback = () => (
  <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
);

function App() {
  const { t, i18n } = useTranslation();
  const [currentView, setCurrentView] = useState<ViewName>(ViewName.PATIENTS);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [viewingPatientId, setViewingPatientId] = useState<number | null>(null);
  const [editingPatientId, setEditingPatientId] = useState<number | null>(null);
  const [showPatientEditModal, setShowPatientEditModal] = useState(false);
  const [refreshDetailKey, setRefreshDetailKey] = useState(0);
  const { notifications, removeNotification, showNotification, showSuccess, showError, showInfo } =
    useNotification();

  // Load and apply user preferences on startup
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

  // Check if it's the first time opening the app (practitioner not set up)
  // Defer this check to not block initial render
  useEffect(() => {
    const checkFirstTime = async () => {
      try {
        const practitioner = await window.electronAPI.practitioner.get();
        // If practitioner exists and has a name, it's not the first time - switch to patients view
        if (practitioner && practitioner.name) {
          setCurrentView(ViewName.PATIENTS);
        }
        // Otherwise, stay on practitioner view (first time setup)
      } catch (error) {
        console.error('Error checking practitioner:', error);
        // On error, stay on practitioner view to be safe
      }
    };
    // Defer to next tick to allow UI to render first
    const timeoutId = setTimeout(() => {
      checkFirstTime();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, []);

  const loadPatients = async () => {
    try {
      const loadedPatients = await window.electronAPI.patients.getAll();
      setPatients(loadedPatients);
    } catch (error) {
      console.error('Error loading patients:', error);
      showError(t('patients.loadError'));
    }
  };

  // Load patients on mount - defer to next tick to not block initial render
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      loadPatients();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, []);

  // Re-load data when the database signals it's ready (e.g. after legacy JSON migration)
  // This handles the race condition where the renderer fetches data before DB init completes
  useEffect(() => {
    const cleanup = window.electronAPI.onDbReady(() => {
      loadPatients();
    });
    return cleanup;
  }, []);

  const showView = (viewName: ViewName) => {
    setCurrentView(viewName);
  };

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
