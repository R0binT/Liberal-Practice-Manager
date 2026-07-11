'use strict';

/**
 * Repairs better-sqlite3/keytar when Electron fails with ERR_DLOPEN_FAILED /
 * "is not a valid Win32 application" (wrong ABI or stale .vite/build copy).
 *
 * Run from Windows PowerShell or CMD — not WSL — so natives target win32.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '..');
const { assertNotWslForElectronDev } = require('./assert-not-wsl-electron.cjs');

assertNotWslForElectronDev();

const buildNodeModules = path.join(repoRoot, '.vite', 'build', 'node_modules');

if (fs.existsSync(buildNodeModules)) {
  fs.rmSync(buildNodeModules, { recursive: true, force: true });
  console.log('Removed .vite/build/node_modules');
}

const rebuildRoot = spawnSync('npm', ['run', 'rebuild:electron'], {
  cwd: repoRoot,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (rebuildRoot.status !== 0) {
  process.exit(rebuildRoot.status ?? 1);
}

console.log('Native modules rebuilt for Electron. Run: npm run start');
