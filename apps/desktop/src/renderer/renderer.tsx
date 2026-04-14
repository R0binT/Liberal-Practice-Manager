import React from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import i18n from './i18n/config'; // Initialize i18n before rendering App
import { applyDarkModeToDocument } from './lib/dark-mode-dom';
import { MuiThemeProvider } from './theme/MuiThemeProvider';

// Global error handler for uncaught errors
window.addEventListener('error', event => {
  console.error('Uncaught error:', event.error);
});

window.addEventListener('unhandledrejection', event => {
  console.error('Unhandled promise rejection:', event.reason);
});

// Apply dark mode immediately before React renders to avoid flash
const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
applyDarkModeToDocument(savedDarkMode);

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

try {
  const root = createRoot(container);
  // In dev, StrictMode intentionally double-invokes lifecycles/effects.
  // Keep it opt-in to avoid noisy duplicate IPC calls while profiling UX performance.
  const shouldUseStrictMode =
    import.meta.env.DEV && import.meta.env.VITE_ENABLE_STRICT_MODE === 'true';
  if (shouldUseStrictMode) {
    root.render(
      <React.StrictMode>
        <MuiThemeProvider>
          <App />
        </MuiThemeProvider>
      </React.StrictMode>
    );
  } else {
    root.render(
      <MuiThemeProvider>
        <App />
      </MuiThemeProvider>
    );
  }
} catch (error) {
  console.error('Failed to render app:', error);
  container.innerHTML = `
    <div style="padding: 2rem; text-align: center; font-family: sans-serif;">
      <h2>${i18n.t('errors.startupError')}</h2>
      <p>${i18n.t('errors.startupErrorDescription')}</p>
      <pre style="text-align: left; background: #f0f0f0; padding: 1rem; border-radius: 4px; overflow: auto;">
        ${error instanceof Error ? error.toString() : String(error)}
      </pre>
      <button onclick="window.location.reload()" style="margin-top: 1rem; padding: 0.5rem 1rem;">${i18n.t('common.reload')}</button>
    </div>
  `;
}
