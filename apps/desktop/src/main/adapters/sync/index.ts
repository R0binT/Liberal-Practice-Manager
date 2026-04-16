import { persistence } from '../../persistence';

import { SyncService } from './sync-service';

export const syncService = new SyncService(persistence, undefined, changes =>
  persistence.applyRemoteSyncChanges(changes)
);
