import fs from 'node:fs';
import path from 'node:path';

import { DB_FILENAME } from '@practice-manager/shared';

import { getAllAppUserDataPathCandidates } from '../apps/desktop/src/main/adapters/persistence/schema';

const DB_SUFFIXES = ['', '-wal', '-shm'] as const;

const unlinkIfExists = (filePath: string): boolean => {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  fs.unlinkSync(filePath);
  return true;
};

const wipeDatabase = (): void => {
  const roots = getAllAppUserDataPathCandidates();
  let deletedAny = false;

  for (const root of roots) {
    const dbPath = path.join(root, DB_FILENAME);
    for (const suffix of DB_SUFFIXES) {
      const file = dbPath + suffix;
      if (unlinkIfExists(file)) {
        console.log(`   Deleted: ${file}`);
        deletedAny = true;
      }
    }

    const jsonPath = dbPath.replace(/\.db$/, '.json');
    if (unlinkIfExists(jsonPath)) {
      console.log(`   Deleted legacy JSON: ${jsonPath}`);
      deletedAny = true;
    }
  }

  if (deletedAny) {
    console.log('✅ Database files wiped in all known user data locations.');
  } else {
    console.log('ℹ️  No database files found in known user data folders.');
    console.log('   Checked:', roots.join(', '));
  }
};

wipeDatabase();
