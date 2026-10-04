/**
 * Window management utilities
 */

import path from 'node:path';

import { BrowserWindow, Menu, MenuItem } from 'electron';

import { WINDOW_CONFIG, CSP_HEADER_DEV, CSP_HEADER_PROD } from '../config/constants';
import { isScreenshotMode } from '../framework/screenshot-mode-bootstrap';

/**
 * Create the main application window
 */
export function createMainWindow(): BrowserWindow {
  const devServerUrl = MAIN_WINDOW_VITE_DEV_SERVER_URL;
  const isDevMode = Boolean(devServerUrl);
  const cspHeader = isDevMode ? CSP_HEADER_DEV : CSP_HEADER_PROD;
  const mainWindow = new BrowserWindow({
    width: WINDOW_CONFIG.width,
    height: WINDOW_CONFIG.height,
    minWidth: WINDOW_CONFIG.minWidth,
    minHeight: WINDOW_CONFIG.minHeight,
    title: 'Gestionnaire Cabinet Liberal',
    show: false, // Don't show until ready - improves perceived performance
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      // Disable DevTools in production so users cannot open them
      devTools: isDevMode,
      // Enable background throttling for better performance
      backgroundThrottling: true,
      // Performance optimizations
      enableWebSQL: false, // Disable WebSQL (deprecated, not needed)
      spellcheck: false, // Disable spellcheck for faster startup (can be enabled per-field if needed)
    },
  });

  // Show window when ready to prevent white flash
  // Use setImmediate to ensure window is shown as soon as possible
  mainWindow.once('ready-to-show', () => {
    setImmediate(() => {
      mainWindow?.show();
      // Focus window after showing for better UX
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.focus();
      }
    });
  });

  // Set Content Security Policy
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspHeader],
      },
    });
  });

  // Electron 40 passes one event object. The old (level, message) arguments
  // log a deprecation warning on every console message.
  mainWindow.webContents.on('console-message', event => {
    const message = event.message;
    const isHarmlessDevToolsNoise =
      message.includes('Autofill.enable') ||
      message.includes('Autofill.setAddresses') ||
      message.includes('Autofocus processing was blocked');
    if (isHarmlessDevToolsNoise) {
      event.preventDefault();
    }
  });

  // Load the app
  if (isDevMode && devServerUrl) {
    mainWindow.loadURL(devServerUrl);
    if (!isScreenshotMode()) {
      mainWindow.webContents.openDevTools();
    }
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  return mainWindow;
}

/**
 * Create context menu for input fields
 */
export function createContextMenu(): Electron.Menu {
  const contextMenu = new Menu();

  contextMenu.append(
    new MenuItem({
      label: 'Couper',
      role: 'cut',
    })
  );
  contextMenu.append(
    new MenuItem({
      label: 'Copier',
      role: 'copy',
    })
  );
  contextMenu.append(
    new MenuItem({
      label: 'Coller',
      role: 'paste',
    })
  );
  contextMenu.append(
    new MenuItem({
      label: 'Select all',
      role: 'selectAll',
    })
  );

  return contextMenu;
}
