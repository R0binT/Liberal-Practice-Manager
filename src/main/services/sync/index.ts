import { dbManager } from '../data';

import { SyncService } from './sync-service';

export const syncService = new SyncService(dbManager, undefined, changes =>
  dbManager.applyRemoteSyncChanges(changes)
);
