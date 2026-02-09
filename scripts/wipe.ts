import fs from 'node:fs';

import { getDbPathForScripts } from '../src/main/services/data/schema';

function wipeDatabase() {
  const dbPath = getDbPathForScripts();

  if (fs.existsSync(dbPath)) {
    try {
      fs.unlinkSync(dbPath);
      console.log('✅ Database wiped successfully!');
      console.log(`   Deleted: ${dbPath}`);
    } catch (error) {
      console.error('❌ Error deleting database:', error);
      process.exit(1);
    }
  } else {
    console.log('ℹ️  Database file does not exist.');
    console.log(`   Path: ${dbPath}`);
  }

  // Also remove legacy JSON file if present (migration leftover)
  const jsonPath = dbPath.replace(/\.db$/, '.json');
  if (fs.existsSync(jsonPath)) {
    try {
      fs.unlinkSync(jsonPath);
      console.log(`   Deleted legacy JSON: ${jsonPath}`);
    } catch {
      // Ignore
    }
  }
}

wipeDatabase();
