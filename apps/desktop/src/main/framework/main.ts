/**
 * Main Electron process entry point
 */

import { app, BrowserWindow, dialog } from 'electron';
import started from 'electron-squirrel-startup';

import {
  getCanonicalUserDataPath,
  migrateLegacyUserDataDirIfNeeded,
} from '../adapters/persistence/user-data-locations';
import { registerOsTriggeredSessionLock } from '../adapters/security/os-session-lock';
import { reminderUseCases } from '../composition/reminder-use-cases-instance';
import { registerAllHandlers, setMainWindowForHandlers } from '../ipc';
import { persistence } from '../persistence';
import { logger } from '../utils/logger';
import { createMainWindow, createContextMenu } from '../utils/window';

import { bootstrapScreenshotModeIfNeeded, isScreenshotMode } from './screenshot-mode-bootstrap';

const debugPort = process.env.SCREENSHOTS_DEBUG_PORT?.trim();
if (debugPort) {
  app.commandLine.appendSwitch('remote-debugging-port', debugPort);
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling
if (started) {
  app.quit();
}

app.setPath('userData', getCanonicalUserDataPath());
migrateLegacyUserDataDirIfNeeded((message, context) => {
  logger.info(message, context);
});

let mainWindow: BrowserWindow | null = null;

/**
 * Create the main application window
 */
function createWindow(): void {
  try {
    mainWindow = createMainWindow();
    setMainWindowForHandlers(mainWindow);
    registerOsTriggeredSessionLock(() => mainWindow);

    // Create and attach context menu for input fields
    // Defer context menu creation to not block window creation
    let contextMenu: Electron.Menu | null = null;
    const getContextMenu = () => {
      if (!contextMenu) {
        contextMenu = createContextMenu();
      }
      return contextMenu;
    };

    mainWindow.webContents.on('context-menu', (event, params) => {
      const { selectionText, editFlags } = params;

      // Show menu if element is editable or there's selected text
      const isEditable =
        editFlags.canCut || editFlags.canCopy || editFlags.canPaste || editFlags.canSelectAll;

      if (isEditable || selectionText) {
        getContextMenu().popup();
      } else if (process.env.NODE_ENV === 'production') {
        // In production, prevent default context menu (Inspect Element, etc.)
        event.preventDefault();
      }
    });

    // Handle window close
    mainWindow.on('closed', () => {
      mainWindow = null;
      setMainWindowForHandlers(null);
    });

    logger.info('Main window created successfully');
  } catch (error) {
    logger.error('Failed to create main window', error);
    app.quit();
  }
}

/**
 * Initialize the application
 */
async function initializeApp(): Promise<void> {
  try {
    logger.info('Initializing application');
    const screenshotMode = isScreenshotMode();

    if (screenshotMode) {
      await persistence.ensureInitialized();
      await bootstrapScreenshotModeIfNeeded();
      logger.info('Database initialized (screenshot mode)');
    }

    // Create window immediately for faster perceived startup
    createWindow();

    // Register critical handlers first (needed for window to function)
    registerAllHandlers();

    // Minimal periodic reminders loop; full scheduler controls come in subsequent increments.
    const reminderIntervalMs = 60 * 1000;
    setInterval(() => {
      void persistence
        .ensureInitialized()
        .then(() => reminderUseCases.processDueReminders(new Date().toISOString()))
        .catch(error => {
          logger.error('Reminder background tick failed', error);
        });
    }, reminderIntervalMs);

    if (screenshotMode) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('db:ready');
      }
    } else {
      // Initialize database asynchronously after window is shown
      // This prevents blocking the UI thread during startup
      setImmediate(async () => {
        try {
          await persistence.ensureInitialized();
          logger.info('Database initialized');
          // Notify the renderer that the database is ready so it can load data
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('db:ready');
          }
        } catch (error) {
          logger.error('Failed to initialize database', error);
          const message = error instanceof Error ? error.message : 'Unknown database error';
          dialog.showErrorBox('Database', message);
          app.quit();
        }
      });
    }

    logger.info('Application initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize application', error);
    app.quit();
  }
}

// Initialize database and create window when app is ready
app.whenReady().then(() => {
  initializeApp();
});

let isDatabaseClosedForQuit = false;

// Quit when all windows are closed
app.on('window-all-closed', () => {
  logger.info('All windows closed, quitting');
  app.quit();
});

// Close SQLite before the process exits. Electron does not await async listeners.
app.on('before-quit', event => {
  if (isDatabaseClosedForQuit) {
    return;
  }
  event.preventDefault();
  logger.info('Application quitting, closing database');
  void persistence
    .close()
    .catch(error => {
      logger.error('Failed to close database', error);
    })
    .finally(() => {
      isDatabaseClosedForQuit = true;
      app.quit();
    });
});

// On macOS, re-create window when dock icon is clicked (only if app is still running)
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    logger.info('Recreating window on macOS activate');
    createWindow();
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', error => {
  logger.error('Uncaught exception', error);
  app.quit();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', reason => {
  logger.error('Unhandled promise rejection', reason);
});
