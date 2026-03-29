/**
 * SQLite schema for the application database.
 * Schema SQL from shared package; path logic is Electron/Node-specific.
 */

import { DB_FILENAME, SCHEMA_MIGRATIONS, SCHEMA_SQL } from '@practice-manager/shared';

export { DB_FILENAME, SCHEMA_MIGRATIONS, SCHEMA_SQL };

export {
  APP_USER_DATA_DIR_NAME,
  getAllAppUserDataPathCandidates,
  getCanonicalUserDataPath,
  getDbPathForScripts,
} from './user-data-locations';
