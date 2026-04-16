/**
 * Composition root: canonical {@link PersistencePort} for the desktop process.
 * Driving adapters (IPC, calendar sync, security) depend on this port instead of SQLite.
 */

import type { PersistencePort } from '@practice-manager/application';

import { dbManager } from './adapters/persistence/database';

export const persistence: PersistencePort = dbManager;
