/**
 * Headless / automation helpers when PRACTICE_MANAGER_SCREENSHOT_MODE=1.
 * Auto-initializes security without a session password so Playwright can drive the UI.
 * Only use with a disposable PRACTICE_MANAGER_USER_DATA directory.
 */

import { getAuthStatus, setupSecurityWithoutSessionLock } from '../adapters/security/auth';

export const isScreenshotMode = (): boolean => process.env.PRACTICE_MANAGER_SCREENSHOT_MODE === '1';

export async function bootstrapScreenshotModeIfNeeded(): Promise<void> {
  if (!isScreenshotMode()) {
    return;
  }
  if (getAuthStatus() !== 'uninitialized') {
    return;
  }
  await setupSecurityWithoutSessionLock();
}
