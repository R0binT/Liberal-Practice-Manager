import type {
  RemoteSyncChange,
  SyncChangeRecord,
  SyncConfig,
  SyncStatus,
  TriggerSyncResult,
} from '../../../shared/types';
import { decryptText, encryptText } from '../security/crypto';

import { resolveConflict, type SyncConflict } from './conflict-resolution';
import { HttpSyncClient } from './http-sync-client';

const META_SYNC_ENDPOINT = 'sync:endpointUrl';
const META_SYNC_DEVICE_ID = 'sync:deviceId';
const META_SYNC_AUTH_TOKEN = 'sync:authToken';
const META_SYNC_PROVIDER = 'sync:provider';
const META_SYNC_LAST_SYNC_AT = 'sync:lastSyncAt';
const META_SYNC_LAST_ERROR = 'sync:lastError';
const ENV_SYNC_PROVIDER = 'PRACTICE_MANAGER_SYNC_PROVIDER';
const ENV_SYNC_ENDPOINT_URL = 'PRACTICE_MANAGER_SYNC_ENDPOINT_URL';
const ENV_SYNC_DEVICE_ID = 'PRACTICE_MANAGER_SYNC_DEVICE_ID';
const ENV_SYNC_AUTH_TOKEN = 'PRACTICE_MANAGER_SYNC_AUTH_TOKEN';

type SyncConfigSource = 'stored' | 'env';

interface SyncMetaStore {
  getMetaValue(key: string): string | undefined;
  setMetaValue(key: string, value: string): void;
  listPendingSyncChanges(limit?: number): SyncChangeRecord[];
  getPendingSyncChangesCount(): number;
  markSyncChangesSynced(changeIds: number[]): void;
  markSyncChangesFailed(changeIds: number[], errorMessage: string): void;
}

export class SyncService {
  private readonly metaStore: SyncMetaStore;
  private readonly syncClient: HttpSyncClient;
  private readonly remoteChangeApplier: (changes: RemoteSyncChange[]) => number;

  public constructor(
    metaStore: SyncMetaStore,
    syncClient = new HttpSyncClient(),
    remoteChangeApplier: (changes: RemoteSyncChange[]) => number = () => 0
  ) {
    this.metaStore = metaStore;
    this.syncClient = syncClient;
    this.remoteChangeApplier = remoteChangeApplier;
  }

  private getAuthToken(): string | undefined {
    const encryptedToken = this.metaStore.getMetaValue(META_SYNC_AUTH_TOKEN);
    if (!encryptedToken) {
      return undefined;
    }
    return decryptText(encryptedToken);
  }

  private readEnvironmentValue(variableName: string): string | undefined {
    const rawValue = process.env[variableName];
    if (typeof rawValue !== 'string') {
      return undefined;
    }
    const trimmedValue = rawValue.trim();
    return trimmedValue.length > 0 ? trimmedValue : undefined;
  }

  private getStoredConfigOrUndefined(): SyncConfig | undefined {
    const provider = this.metaStore.getMetaValue(META_SYNC_PROVIDER);
    const endpointUrl = this.metaStore.getMetaValue(META_SYNC_ENDPOINT);
    const deviceId = this.metaStore.getMetaValue(META_SYNC_DEVICE_ID);
    const authToken = this.getAuthToken();
    if (provider !== 'http-backend' || !endpointUrl || !deviceId || !authToken) {
      return undefined;
    }
    return {
      provider,
      endpointUrl,
      deviceId,
      authToken,
    };
  }

  private getEnvironmentConfigOrUndefined(): SyncConfig | undefined {
    const providerValue = this.readEnvironmentValue(ENV_SYNC_PROVIDER) ?? 'http-backend';
    if (providerValue !== 'http-backend') {
      return undefined;
    }
    const endpointUrl = this.readEnvironmentValue(ENV_SYNC_ENDPOINT_URL);
    const deviceId = this.readEnvironmentValue(ENV_SYNC_DEVICE_ID);
    const authToken = this.readEnvironmentValue(ENV_SYNC_AUTH_TOKEN);
    if (!endpointUrl || !deviceId || !authToken) {
      return undefined;
    }
    return {
      provider: 'http-backend',
      endpointUrl,
      deviceId,
      authToken,
    };
  }

  private getConfigOrUndefined(): SyncConfig | undefined {
    return this.getStoredConfigOrUndefined() ?? this.getEnvironmentConfigOrUndefined();
  }

  private getConfigWithSource():
    | { config: SyncConfig; source: SyncConfigSource }
    | { config: undefined; source: 'none' } {
    const storedConfig = this.getStoredConfigOrUndefined();
    if (storedConfig) {
      return { config: storedConfig, source: 'stored' };
    }
    const environmentConfig = this.getEnvironmentConfigOrUndefined();
    if (environmentConfig) {
      return { config: environmentConfig, source: 'env' };
    }
    return { config: undefined, source: 'none' };
  }

  public getStatus(): SyncStatus {
    const configWithSource = this.getConfigWithSource();
    const config = configWithSource.config;
    const pendingChanges = this.metaStore.getPendingSyncChangesCount();
    const lastError = this.metaStore.getMetaValue(META_SYNC_LAST_ERROR) ?? undefined;
    return {
      isConfigured: config != null,
      provider: config?.provider ?? 'none',
      configSource: configWithSource.source,
      lastSyncAt: this.metaStore.getMetaValue(META_SYNC_LAST_SYNC_AT) ?? null,
      pendingChanges,
      state: lastError ? 'error' : 'idle',
      errorMessage: lastError,
    };
  }

  public saveConfig(config: SyncConfig): SyncStatus {
    this.metaStore.setMetaValue(META_SYNC_PROVIDER, config.provider);
    this.metaStore.setMetaValue(META_SYNC_ENDPOINT, config.endpointUrl);
    this.metaStore.setMetaValue(META_SYNC_DEVICE_ID, config.deviceId);
    this.metaStore.setMetaValue(META_SYNC_AUTH_TOKEN, encryptText(config.authToken));
    this.metaStore.setMetaValue(META_SYNC_LAST_ERROR, '');
    return this.getStatus();
  }

  private splitConflicts(changes: SyncChangeRecord[], conflicts: SyncConflict[]): number[] {
    const changeById = new Map(changes.map(change => [change.id, change]));
    const resolvedAsSynced: number[] = [];
    for (const conflict of conflicts) {
      const local = changeById.get(conflict.changeId);
      if (!local) {
        continue;
      }
      const resolution = resolveConflict(local, conflict);
      if (resolution === 'accept_remote') {
        resolvedAsSynced.push(local.id);
      }
    }
    return resolvedAsSynced;
  }

  public async triggerSync(): Promise<TriggerSyncResult> {
    const config = this.getConfigOrUndefined();
    if (!config) {
      return { success: false, syncedAt: null, error: 'Sync is not configured' };
    }
    const pendingChanges = this.metaStore.listPendingSyncChanges(500);
    let pulledChangesCount = 0;
    try {
      if (pendingChanges.length === 0) {
        const pullResult = await this.syncClient.pullChanges(config, this.getStatus().lastSyncAt);
        pulledChangesCount = this.applyRemoteChanges(pullResult.changes);
        const now = new Date().toISOString();
        this.metaStore.setMetaValue(META_SYNC_LAST_SYNC_AT, now);
        this.metaStore.setMetaValue(META_SYNC_LAST_ERROR, '');
        return {
          success: true,
          syncedAt: now,
          pushedChanges: 0,
          pulledChanges: pulledChangesCount,
          remainingPending: 0,
        };
      }
      const response = await this.syncClient.pushChanges(config, pendingChanges);
      const conflictAcceptedIds = this.splitConflicts(pendingChanges, response.conflicts ?? []);
      const syncedIds = [...new Set([...response.acceptedChangeIds, ...conflictAcceptedIds])];
      this.metaStore.markSyncChangesSynced(syncedIds);
      const pullResult = await this.syncClient.pullChanges(config, this.getStatus().lastSyncAt);
      pulledChangesCount = this.applyRemoteChanges(pullResult.changes);
      const now = new Date().toISOString();
      this.metaStore.setMetaValue(META_SYNC_LAST_SYNC_AT, now);
      this.metaStore.setMetaValue(META_SYNC_LAST_ERROR, '');
      const remainingPending = this.metaStore.getPendingSyncChangesCount();
      return {
        success: true,
        syncedAt: now,
        pushedChanges: syncedIds.length,
        pulledChanges: pulledChangesCount,
        remainingPending,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown sync error';
      const attemptedIds = new Set(pendingChanges.map(change => change.id));
      const stillPendingIds = this.metaStore
        .listPendingSyncChanges(500)
        .map(change => change.id)
        .filter(changeId => attemptedIds.has(changeId));
      this.metaStore.markSyncChangesFailed(stillPendingIds, message);
      this.metaStore.setMetaValue(META_SYNC_LAST_ERROR, message);
      return { success: false, syncedAt: null, error: message };
    }
  }

  private applyRemoteChanges(changes: RemoteSyncChange[]): number {
    if (changes.length === 0) {
      return 0;
    }
    return this.remoteChangeApplier(changes);
  }
}
