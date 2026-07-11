'use strict';

/**
 * Electron on this project targets Windows (win32). Running forge/vite from WSL
 * compiles native addons for Linux, which breaks at runtime with ERR_DLOPEN_FAILED.
 */

const fs = require('node:fs');

const isRunningUnderWsl = () => {
  if (process.platform !== 'linux') {
    return false;
  }
  try {
    const version = fs.readFileSync('/proc/version', 'utf8').toLowerCase();
    return version.includes('microsoft') || version.includes('wsl');
  } catch {
    return false;
  }
};

const printWslElectronMessage = () => {
  // eslint-disable-next-line no-console
  console.error(`
[Liberal Practice Manager] Electron dev cannot run from WSL.

Native modules (better-sqlite3, keytar) must be built for Windows, not Linux.

Use Windows PowerShell or CMD instead:

  cd C:\\Users\\Artax\\Documents\\sandie\\Liberal-practice-manager
  npm run fix:natives
  npm run dev

(WSL paths like /mnt/c/... compile the wrong .node binaries.)
`);
};

const assertNotWslForElectronDev = () => {
  if (isRunningUnderWsl()) {
    printWslElectronMessage();
    process.exit(1);
  }
};

module.exports = {
  isRunningUnderWsl,
  printWslElectronMessage,
  assertNotWslForElectronDev,
};

if (require.main === module) {
  assertNotWslForElectronDev();
}
