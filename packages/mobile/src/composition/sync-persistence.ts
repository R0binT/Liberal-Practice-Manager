import type { MobileSqlitePersistence } from '@/adapters/persistence/mobile-sqlite-persistence';

import { getMobilePersistence } from './root';

export const getPersistenceForSync = async (): Promise<MobileSqlitePersistence> =>
  getMobilePersistence();