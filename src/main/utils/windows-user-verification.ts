/**
 * Triggers Windows Hello / PIN / password user verification (UserConsentVerifier).
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { app, BrowserWindow } from 'electron';

const VERIFICATION_TIMEOUT_MS = 30_000;
const CONSENT_MESSAGE_ENV = 'LPM_USER_CONSENT_MESSAGE';

const getScriptPath = (): string => {
  const candidates: string[] = [];
  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'scripts', 'windows-user-consent.ps1'));
  }
  // Prefer the source checkout (works reliably when running from WSL/C:\).
  candidates.push(path.join(process.cwd(), 'scripts', 'windows-user-consent.ps1'));
  // Fallback to whatever Electron thinks the app path is.
  candidates.push(path.join(app.getAppPath(), 'scripts', 'windows-user-consent.ps1'));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return (
    candidates[candidates.length - 1] ??
    path.join(app.getAppPath(), 'scripts', 'windows-user-consent.ps1')
  );
};

/**
 * Copies the script to %TEMP% on a normal Windows drive letter path.
 * Projects opened from WSL use paths like `\\wsl$\...` or `\\wsl.localhost\...`;
 * PowerShell `-File` there often fails to run WinRT and Hello never appears.
 */
const materializeScriptOnWindowsTemp = (sourcePath: string): string => {
  const tempDir = app.getPath('temp');
  const dest = path.join(
    tempDir,
    `lpm-user-consent-${String(process.pid)}-${String(Date.now())}.ps1`
  );
  fs.copyFileSync(sourcePath, dest);
  return dest;
};

/**
 * Shows the system verification UI. Resolves on success; rejects if cancelled or unavailable.
 *
 * Uses a **visible** console (`windowsHide: false`). Passes the user-facing string via
 * **`LPM_USER_CONSENT_MESSAGE`** so argv quoting is not needed. Runs **`-File`** against a
 * copy under **`app.getPath('temp')`** so WSL-backed project paths do not break verification.
 */
export const requestWindowsUserVerification = async (message: string): Promise<void> => {
  const scriptPath = getScriptPath();
  if (!fs.existsSync(scriptPath)) {
    throw new Error(
      `OS verification script not found at ${scriptPath}. Reinstall or run from a full checkout.`
    );
  }
  const safeMessage = message.split(String.fromCharCode(0)).join('');
  let tempScript: string | null = null;
  let focusedWindow: BrowserWindow | null = null;
  let shouldRestoreAlwaysOnTop = false;
  let previousAlwaysOnTop = false;
  try {
    tempScript = materializeScriptOnWindowsTemp(scriptPath);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot prepare Windows user verification script: ${detail}`);
  }
  const ps = process.env.SystemRoot
    ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    : 'powershell.exe';
  const args = ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', tempScript];
  const childEnv = {
    ...process.env,
    [CONSENT_MESSAGE_ENV]: safeMessage,
  };
  try {
    focusedWindow = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
    shouldRestoreAlwaysOnTop = Boolean(focusedWindow);
    previousAlwaysOnTop = focusedWindow?.isAlwaysOnTop() ?? false;
    if (focusedWindow && !previousAlwaysOnTop) {
      try {
        focusedWindow.setAlwaysOnTop(true, 'modal-panel');
        focusedWindow.show();
        focusedWindow.focus();
      } catch {
        /* non-fatal */
      }
    }
    await new Promise<void>((resolve, reject) => {
      const child = spawn(ps, args, {
        windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: childEnv,
      });
      let stderr = '';
      const drainStream = (
        stream: NodeJS.ReadableStream | null,
        onData: (chunk: string) => void
      ): void => {
        if (!stream) return;
        stream.setEncoding('utf8');
        stream.on('data', (chunk: string) => {
          onData(chunk);
        });
      };
      drainStream(child.stdout, () => {
        /* ignore stdout to prevent pipe backpressure */
      });
      drainStream(child.stderr, (chunk: string) => {
        stderr += chunk;
      });
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        child.kill();
        reject(new Error('Windows user verification timed out.'));
      }, VERIFICATION_TIMEOUT_MS);
      const finish = (err: Error | null): void => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      };
      child.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          finish(
            new Error(
              'PowerShell was not found. Run the Windows build from Windows, not WSL Linux.'
            )
          );
          return;
        }
        finish(error);
      });
      child.on('close', (code, signal) => {
        if (signal) {
          finish(new Error(`Windows user verification ended (${signal}). ${stderr}`.trim()));
          return;
        }
        if (code === 0) {
          finish(null);
          return;
        }
        finish(
          new Error(`Windows user verification failed (exit ${String(code)}). ${stderr}`.trim())
        );
      });
    });
    // After the prompt resolves, restore z-order so normal window behavior resumes.
    if (focusedWindow && shouldRestoreAlwaysOnTop && !previousAlwaysOnTop) {
      try {
        focusedWindow.setAlwaysOnTop(false);
      } catch {
        /* non-fatal */
      }
    }
  } finally {
    // Restore z-order even if the verification fails/timeouts.
    if (focusedWindow && shouldRestoreAlwaysOnTop && !previousAlwaysOnTop) {
      try {
        focusedWindow.setAlwaysOnTop(false);
      } catch {
        /* non-fatal */
      }
    }
    if (tempScript !== null) {
      try {
        fs.unlinkSync(tempScript);
      } catch {
        /* ignore */
      }
    }
  }
};
