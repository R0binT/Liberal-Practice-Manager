/**
 * Captures real UI screenshots for docs/user-guide via Playwright + Chrome DevTools Protocol.
 *
 * Prerequisites: npm install && npx playwright install chromium
 *
 * Usage: npm run screenshots
 */

'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const userDataDir = path.join(repoRoot, '.cache', 'lpm-screenshot-session');
const outDir = path.join(repoRoot, 'docs', 'user-guide', 'screenshots');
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
        } else {
          reject(new Error(`HTTP ${res.statusCode}`));
        }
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
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }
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
  mkdirp(outDir);

  const baseEnv = {
    ...process.env,
    PRACTICE_MANAGER_USER_DATA: userDataDir,
    NODE_ENV: 'development',
    SCREENSHOT_FAKE_DATA: '1',
  };

  let ranRebuildNodeCli = false;
  let child = null;
  let browser;

  try {
    console.log('Rebuilding better-sqlite3 for Node (required by npm run seed)…');
    const rebuildNode = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'rebuild:node-cli'], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: true,
    });
    if (rebuildNode.status !== 0) {
      throw new Error(`rebuild:node-cli exited with code ${rebuildNode.status}`);
    }
    ranRebuildNodeCli = true;

    console.log('Seeding disposable database…');
    const seedResult = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'seed'], {
      cwd: repoRoot,
      env: baseEnv,
      stdio: 'inherit',
      shell: true,
    });
    if (seedResult.status !== 0) {
      throw new Error(`seed exited with code ${seedResult.status}`);
    }

    console.log('Starting Electron (electron-forge) with remote debugging…');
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

    try {
      await waitForDevToolsPort(debugPort, 180000);
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`);
      const page = await waitForRendererPage(browser, 120000);

      await page.waitForSelector('[data-testid="nav-patients"]', { timeout: 120000 });
      await sleep(2000);

      await page.evaluate(
        ([key, json]) => {
          localStorage.setItem(key, json);
          localStorage.setItem('i18nextLng', 'en');
        },
        [COMMERCIAL_PREVIEW_KEY, commercialPreviewJson]
      );
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="nav-patients"]', { timeout: 120000 });
      await sleep(2500);

      const viewport = { width: 1360, height: 860 };
      await page.setViewportSize(viewport);

      await page.screenshot({
        path: path.join(outDir, 'ug-01-main-navigation.png'),
        fullPage: false,
      });

      const shots = [
        ['nav-patients', 'ug-02-patients-list.png'],
        ['nav-appointments', 'ug-03-appointments-calendar.png'],
        ['nav-billing', 'ug-04-billing.png'],
        ['nav-quotes', 'ug-09-quotes.png'],
        ['nav-practitioner', 'ug-05-practitioner-profile.png'],
        ['nav-settings', 'ug-06-settings.png'],
        ['nav-security', 'ug-14-security.png'],
        ['nav-backup-restore', 'ug-15-backup-restore.png'],
        ['nav-gdpr', 'ug-08-gdpr.png'],
        ['nav-invoice-history', 'ug-13-invoice-history.png'],
        ['nav-monthly-revenue', 'ug-10-monthly-revenue.png'],
        ['nav-email-config', 'ug-11-email-config.png'],
        ['nav-quotes-history', 'ug-12-quotes-history.png'],
      ];

      for (const [testId, fileName] of shots) {
        const handle = page.locator(`[data-testid="${testId}"]`);
        const count = await handle.count();
        if (count === 0) {
          console.warn(`Skip (missing): ${testId}`);
          continue;
        }
        const target = handle.first();
        const disabled = await target.getAttribute('aria-disabled');
        if (disabled === 'true') {
          console.warn(`Skip (disabled): ${testId}`);
          continue;
        }
        await target.click();
        await sleep(1800);
        await page.screenshot({
          path: path.join(outDir, fileName),
          fullPage: false,
        });
      }

      console.log(`Done. PNGs written under ${outDir}`);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
      killTree(child);
      await sleep(1500);
    }
  } finally {
    if (ranRebuildNodeCli) {
      console.log('Restoring native addons for Electron…');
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
