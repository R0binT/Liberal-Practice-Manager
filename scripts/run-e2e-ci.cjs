/**
 * Runs real-user Electron E2E checks via Playwright + CDP.
 *
 * Strategy:
 * - Use a disposable userData directory.
 * - Seed deterministic fake demo data.
 * - Launch the real Electron app with forge start.
 * - Drive UI interactions and assert key user flows.
 */

'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const userDataDir = path.join(repoRoot, '.cache', 'lpm-e2e-session');
const debugPort = Number.parseInt(process.env.SCREENSHOTS_DEBUG_PORT ?? '9222', 10);

const COMMERCIAL_PREVIEW_KEY = 'commercial-access-preview';
const commercialPreviewJson = JSON.stringify({
  tier: 'pro',
  paymentModel: 'not-configured',
  isEnforcementEnabled: false,
  entitledFeatures: [
    'core-patients',
    'core-appointments',
    'advanced-billing-history',
    'advanced-quotes-history',
    'advanced-analytics',
    'advanced-exports',
    'advanced-sync',
  ],
  verificationSource: 'local-preview',
});

function rimraf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function mkdirp(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
          return;
        }
        reject(new Error(`HTTP ${res.statusCode}`));
      });
    });
    req.on('error', reject);
    req.setTimeout(3000, () => {
      req.destroy();
      reject(new Error('timeout'));
    });
  });
}

async function waitForDevToolsPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await httpGetJson(`http://127.0.0.1:${port}/json/version`);
      return;
    } catch {
      await new Promise(r => setTimeout(r, 400));
    }
  }
  throw new Error(`DevTools port ${port} did not open within ${timeoutMs}ms`);
}

async function sleep(ms) {
  await new Promise(r => setTimeout(r, ms));
}

async function waitForRendererPage(browser, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        const u = page.url();
        if (/^https?:\/\/(localhost|127\.0\.0\.1):\d+/.test(u) && !u.includes('devtools')) {
          return page;
        }
      }
    }
    await sleep(500);
  }
  throw new Error('Renderer page (Vite dev URL) not found');
}

function killTree(child) {
  if (!child || !child.pid) {
    return;
  }
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      shell: true,
      stdio: 'ignore',
    });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function assertNavigationRoutes(page) {
  const routes = [
    ['nav-patients', /#\/patients$/],
    ['nav-appointments', /#\/appointments$/],
    ['nav-billing', /#\/billing$/],
    ['nav-quotes', /#\/quotes$/],
    ['nav-invoice-history', /#\/invoice-history$/],
    ['nav-monthly-revenue', /#\/monthly-revenue$/],
    ['nav-settings', /#\/settings$/],
    ['nav-gdpr', /#\/gdpr$/],
  ];

  for (const [testId, expectedUrl] of routes) {
    const handle = page.locator(`[data-testid="${testId}"]`);
    await handle.first().click();
    await page.waitForTimeout(300);
    const currentUrl = page.url();
    assert(
      expectedUrl.test(currentUrl),
      `Navigation failed for ${testId}. Current URL: ${currentUrl}, expected: ${expectedUrl}`
    );
  }
}

async function assertPatientDetailFlow(page) {
  await page.locator('[data-testid="nav-patients"]').first().click();
  await page.waitForSelector('[data-testid="patients-page"]', { timeout: 60000 });
  await page.waitForSelector('[data-testid^="patient-row-"]', { timeout: 60000 });

  await page.locator('[data-testid^="patient-row-"]').first().click();
  await page.waitForSelector('[data-testid="patient-detail-page"]', { timeout: 60000 });

  const detailUrl = page.url();
  assert(
    /#\/patients\/\d+$/.test(detailUrl),
    `Patient detail URL mismatch. Current URL: ${detailUrl}`
  );
}

async function main() {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
    process.exit(1);
  }

  rimraf(userDataDir);
  mkdirp(userDataDir);

  const baseEnv = {
    ...process.env,
    PRACTICE_MANAGER_USER_DATA: userDataDir,
    NODE_ENV: 'development',
    SCREENSHOT_FAKE_DATA: '1',
  };

  let ranRebuildNodeCli = false;
  let child = null;
  let browser = null;

  try {
    console.log('E2E: rebuilding better-sqlite3 for Node seed scripts...');
    const rebuildNode = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'rebuild:node-cli'], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: true,
    });
    if (rebuildNode.status !== 0) {
      throw new Error(`rebuild:node-cli exited with code ${rebuildNode.status}`);
    }
    ranRebuildNodeCli = true;

    console.log('E2E: seeding disposable database...');
    const seedResult = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'seed'], {
      cwd: repoRoot,
      env: baseEnv,
      stdio: 'inherit',
      shell: true,
    });
    if (seedResult.status !== 0) {
      throw new Error(`seed exited with code ${seedResult.status}`);
    }

    console.log(`E2E: starting Electron app with CDP on port ${debugPort}...`);
    child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'start'], {
      cwd: repoRoot,
      env: {
        ...baseEnv,
        PRACTICE_MANAGER_SCREENSHOT_MODE: '1',
        SCREENSHOTS_DEBUG_PORT: String(debugPort),
      },
      shell: true,
      stdio: 'inherit',
    });

    await waitForDevToolsPort(debugPort, 240000);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`);
    const page = await waitForRendererPage(browser, 120000);

    await page.waitForSelector('[data-testid="nav-patients"]', { timeout: 120000 });
    await page.evaluate(
      ([key, json]) => {
        localStorage.setItem(key, json);
        localStorage.setItem('i18nextLng', 'en');
      },
      [COMMERCIAL_PREVIEW_KEY, commercialPreviewJson]
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="nav-patients"]', { timeout: 120000 });

    await assertNavigationRoutes(page);
    await assertPatientDetailFlow(page);

    console.log('E2E: all user-flow checks passed.');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (child) {
      killTree(child);
      await sleep(1500);
    }
    if (ranRebuildNodeCli) {
      console.log('E2E: restoring native addons for Electron runtime...');
      spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'rebuild:electron'], {
        cwd: repoRoot,
        stdio: 'inherit',
        shell: true,
      });
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
