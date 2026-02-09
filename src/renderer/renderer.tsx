import React from 'react';
import { createRoot } from 'react-dom/client';

import './i18n/config'; // Initialize i18n before rendering App
import App from './App';

// Global error handler for uncaught errors
window.addEventListener('error', event => {
  console.error('Uncaught error:', event.error);
});

window.addEventListener('unhandledrejection', event => {
  console.error('Unhandled promise rejection:', event.reason);
});

// Apply dark mode immediately before React renders to avoid flash
const savedDarkMode = localStorage.getItem('dark-mode') === 'true';
if (savedDarkMode) {
  document.documentElement.classList.add('dark-mode');
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

try {
  const root = createRoot(container);
  // Disable StrictMode in production for better performance
  // StrictMode causes double renders in development which is helpful for debugging
  // but unnecessary in production builds
  if (import.meta.env.DEV) {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } else {
    root.render(<App />);
  }
} catch (error) {
  console.error('Failed to render app:', error);
  container.innerHTML = `
    <div style="padding: 2rem; text-align: center; font-family: sans-serif;">
      <h2>Startup error</h2>
      <p>L'application n'a pas pu démarrer.</p>
      <pre style="text-align: left; background: #f0f0f0; padding: 1rem; border-radius: 4px; overflow: auto;">
        ${error instanceof Error ? error.toString() : String(error)}
      </pre>
      <button onclick="window.location.reload()" style="margin-top: 1rem; padding: 0.5rem 1rem;">Recharger</button>
    </div>
  `;
}
