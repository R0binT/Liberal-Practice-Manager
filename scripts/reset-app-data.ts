/**
 * Factory reset: remove all known Electron userData directories for this app.
 * Does not touch the OS keychain / Credential Manager (keytar OS-unlock secret).
 */

import fs from 'node:fs';

import { getAllAppUserDataPathCandidates } from '../apps/desktop/src/main/adapters/persistence/user-data-locations';

const KEYTAR_SERVICE = 'com.liberalpracticemanager.desktop';
const KEYTAR_ACCOUNT = 'os-unlock-dek-v1';

const printKeytarHint = (): void => {
  console.error('');
  console.error('OS unlock (keytar) is not removed by this script.');
  console.error(`  Service: ${KEYTAR_SERVICE}`);
  console.error(`  Account: ${KEYTAR_ACCOUNT}`);
  console.error('  Windows: Credential Manager → Windows Credentials');
  console.error('  macOS: Keychain Access, search for the service name');
};

const main = (): void => {
  const argv = process.argv.slice(2);
  if (!argv.includes('--yes')) {
    console.error('This permanently deletes all app user data folders for this product.');
    console.error('Close the application first, then run:');
    console.error('  npm run reset-app-data -- --yes');
    printKeytarHint();
    process.exit(1);
  }

  const dirs = getAllAppUserDataPathCandidates();
  let removedCount = 0;
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      continue;
    }
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      console.log(`Removed: ${dir}`);
      removedCount += 1;
    } catch (error) {
      console.error(`Failed to remove ${dir}:`, error);
      process.exit(1);
    }
  }

  if (removedCount === 0) {
    console.log('No existing user data directories were found.');
  } else {
    console.log(`Removed ${removedCount} director${removedCount === 1 ? 'y' : 'ies'}.`);
  }
  console.log('');
  console.log('OS unlock (keytar) was not removed; see docs/RESET-APP-DATA.md if you need a full clean.');
  console.log(`  Service: ${KEYTAR_SERVICE}  Account: ${KEYTAR_ACCOUNT}`);
};

main();
