jest.mock('../../adapters/security/auth', () => ({
  getAuthStatus: jest.fn(),
  setupSecurityWithoutSessionLock: jest.fn(async () => undefined),
}));

import { getAuthStatus, setupSecurityWithoutSessionLock } from '../../adapters/security/auth';
import { bootstrapScreenshotModeIfNeeded, isScreenshotMode } from '../screenshot-mode-bootstrap';

const authStatus = getAuthStatus as jest.MockedFunction<typeof getAuthStatus>;
const setupSecurity = setupSecurityWithoutSessionLock as jest.MockedFunction<
  typeof setupSecurityWithoutSessionLock
>;

describe('screenshot-mode-bootstrap', () => {
  const originalMode = process.env.PRACTICE_MANAGER_SCREENSHOT_MODE;

  afterEach(() => {
    if (originalMode === undefined) {
      delete process.env.PRACTICE_MANAGER_SCREENSHOT_MODE;
    } else {
      process.env.PRACTICE_MANAGER_SCREENSHOT_MODE = originalMode;
    }
  });

  it('reports screenshot mode only for the exact flag', () => {
    delete process.env.PRACTICE_MANAGER_SCREENSHOT_MODE;
    expect(isScreenshotMode()).toBe(false);
    process.env.PRACTICE_MANAGER_SCREENSHOT_MODE = '0';
    expect(isScreenshotMode()).toBe(false);
    process.env.PRACTICE_MANAGER_SCREENSHOT_MODE = '1';
    expect(isScreenshotMode()).toBe(true);
  });

  it('does not initialize security outside screenshot mode', async () => {
    delete process.env.PRACTICE_MANAGER_SCREENSHOT_MODE;
    authStatus.mockReturnValue('uninitialized');
    await bootstrapScreenshotModeIfNeeded();
    expect(setupSecurity).not.toHaveBeenCalled();
  });

  it('does not initialize security when the app is already set up', async () => {
    process.env.PRACTICE_MANAGER_SCREENSHOT_MODE = '1';
    authStatus.mockReturnValue('locked');
    await bootstrapScreenshotModeIfNeeded();
    expect(setupSecurity).not.toHaveBeenCalled();
  });

  it('initializes security without a session lock in screenshot mode', async () => {
    process.env.PRACTICE_MANAGER_SCREENSHOT_MODE = '1';
    authStatus.mockReturnValue('uninitialized');
    await bootstrapScreenshotModeIfNeeded();
    expect(setupSecurity).toHaveBeenCalledTimes(1);
  });
});
