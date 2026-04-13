'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const userDataDir = path.join(repoRoot, '.cache', 'lpm-lockscreen-session');
const outFile = path.join(repoRoot, 'docs', 'user-guide', 'screenshots', 'ug-07-unlock-screen.png');
const debugPort = Number.parseInt(process.env.SCREENSHOTS_DEBUG_PORT ?? '9223', 10);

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

async function sleep(ms) {
  await new Promise(r => setTimeout(r, ms));
}

async function waitForDevToolsPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await httpGetJson(`http://127.0.0.1:${port}/json/version`);
      return;
    } catch {
      await sleep(400);
    }
  }
  throw new Error(`DevTools port ${port} did not open within ${timeoutMs}ms`);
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
  const { chromium } = require('playwright');
  rimraf(userDataDir);
  mkdirp(userDataDir);
  mkdirp(path.dirname(outFile));

  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'start'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PRACTICE_MANAGER_USER_DATA: userDataDir,
      SCREENSHOTS_DEBUG_PORT: String(debugPort),
      NODE_ENV: 'development',
    },
    shell: true,
    stdio: 'inherit',
  });

  let browser;
  try {
    await waitForDevToolsPort(debugPort, 180000);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`);
    const page = await waitForRendererPage(browser, 120000);
    await page.setViewportSize({ width: 1360, height: 860 });
    await page.waitForSelector('input[type="password"]', { timeout: 120000 });
    await sleep(1200);
    await page.screenshot({ path: outFile, fullPage: false });
    console.log(`Lockscreen screenshot saved: ${outFile}`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    killTree(child);
    await sleep(1200);
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
