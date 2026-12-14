import {
  SYNC_META_KEYS,
  SYNC_PROTOCOL_VERSION,
  type RemoteSyncChange,
  type SyncChangeRecord,
  type SyncConfig,
  type SyncStatus,
  type TriggerSyncResult,
} from '@practice-manager/shared';

import { decryptText, encryptText } from '../security/crypto';

import {
  countUnresolvedConflicts,
  resolveConflict,
  type SyncConflict,
} from './conflict-resolution';
import { HttpSyncClient } from './http-sync-client';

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
  private syncInProgress = false;

  public constructor(
    metaStore: SyncMetaStore,
    syncClient = new HttpSyncClient(),
    remoteChangeApplier: (changes: RemoteSyncChange[]) => number = () => 0
  ) {
    this.metaStore = metaStore;
    this.syncClient = syncClient;
    this.remoteChangeApplier = remoteChangeApplier;
  }

  private readNegotiatedProtocolVersion(): number | null {
    const raw = this.metaStore.getMetaValue(SYNC_META_KEYS.negotiatedProtocolVersion);
    if (raw == null || raw.trim().length === 0) {
      return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private getAuthToken(): string | undefined {
    const encryptedToken = this.metaStore.getMetaValue(SYNC_META_KEYS.authToken);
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
    const provider = this.metaStore.getMetaValue(SYNC_META_KEYS.provider);
    const endpointUrl = this.metaStore.getMetaValue(SYNC_META_KEYS.endpointUrl);
    const deviceId = this.metaStore.getMetaValue(SYNC_META_KEYS.deviceId);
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

  private resolveDisplayState(
    lastError: string | undefined,
    unresolvedConflicts: number
  ): SyncStatus['state'] {
    if (this.syncInProgress) {
      return 'syncing';
    }
    if (lastError) {
      return 'error';
    }
    if (unresolvedConflicts > 0) {
      return 'conflict';
    }
    return 'idle';
  }

  public getStatus(): SyncStatus {
    const configWithSource = this.getConfigWithSource();
    const config = configWithSource.config;
    const pendingChanges = this.metaStore.getPendingSyncChangesCount();
    const lastErrorRaw = this.metaStore.getMetaValue(SYNC_META_KEYS.lastError);
    const lastError =
      lastErrorRaw != null && lastErrorRaw.trim().length > 0 ? lastErrorRaw : undefined;
    const unresolvedRaw = this.metaStore.getMetaValue(SYNC_META_KEYS.unresolvedConflictsCount);
    const unresolvedConflicts =
      unresolvedRaw != null && unresolvedRaw.trim().length > 0
        ? Number.parseInt(unresolvedRaw, 10) || 0
        : 0;
    return {
      isConfigured: config != null,
      provider: config?.provider ?? 'none',
      configSource: configWithSource.source,
      lastSyncAt: this.metaStore.getMetaValue(SYNC_META_KEYS.lastSyncAt) ?? null,
      lastSuccessAt: this.metaStore.getMetaValue(SYNC_META_KEYS.lastSuccessAt) ?? null,
      lastFailureAt: this.metaStore.getMetaValue(SYNC_META_KEYS.lastFailureAt) ?? null,
      pendingChanges,
      unresolvedConflicts,
      negotiatedProtocolVersion: this.readNegotiatedProtocolVersion(),
      state: this.resolveDisplayState(lastError, unresolvedConflicts),
      errorMessage: lastError,
    };
  }

  public saveConfig(config: SyncConfig): SyncStatus {
    this.metaStore.setMetaValue(SYNC_META_KEYS.provider, config.provider);
    this.metaStore.setMetaValue(SYNC_META_KEYS.endpointUrl, config.endpointUrl);
    this.metaStore.setMetaValue(SYNC_META_KEYS.deviceId, config.deviceId);
    this.metaStore.setMetaValue(SYNC_META_KEYS.authToken, encryptText(config.authToken));
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastError, '');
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

  private async runHandshake(config: SyncConfig): Promise<void> {
    const handshake = await this.syncClient.handshake(config, {
      deviceId: config.deviceId,
      clientKind: 'desktop',
      protocolVersion: SYNC_PROTOCOL_VERSION,
    });
    if (!handshake.accepted) {
      throw new Error(handshake.rejectionReason ?? 'Sync handshake rejected');
    }
    this.metaStore.setMetaValue(
      SYNC_META_KEYS.negotiatedProtocolVersion,
      String(handshake.protocolVersion)
    );
  }

  private recordSyncSuccess(now: string, unresolvedConflicts: number): void {
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastSyncAt, now);
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastSuccessAt, now);
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastError, '');
    this.metaStore.setMetaValue(
      SYNC_META_KEYS.unresolvedConflictsCount,
      String(unresolvedConflicts)
    );
  }

  private recordSyncFailure(message: string, now: string): void {
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastFailureAt, now);
    this.metaStore.setMetaValue(SYNC_META_KEYS.lastError, message);
  }

  public async triggerSync(): Promise<TriggerSyncResult> {
    const config = this.getConfigOrUndefined();
    if (!config) {
      return { success: false, syncedAt: null, error: 'Sync is not configured' };
    }
    const pendingChanges = this.metaStore.listPendingSyncChanges(500);
    let pulledChangesCount = 0;
    let unresolvedConflicts = 0;
    this.syncInProgress = true;
    try {
      await this.runHandshake(config);
      if (pendingChanges.length === 0) {
        const pullResult = await this.syncClient.pullChanges(config, this.getStatus().lastSyncAt);
        pulledChangesCount = this.applyRemoteChanges(pullResult.changes);
        const now = new Date().toISOString();
        this.recordSyncSuccess(now, 0);
        return {
          success: true,
          syncedAt: now,
          pushedChanges: 0,
          pulledChanges: pulledChangesCount,
          remainingPending: 0,
          unresolvedConflicts: 0,
        };
      }
      const response = await this.syncClient.pushChanges(config, pendingChanges);
      const conflictList = response.conflicts ?? [];
      unresolvedConflicts = countUnresolvedConflicts(pendingChanges, conflictList);
      const conflictAcceptedIds = this.splitConflicts(pendingChanges, conflictList);
      const syncedIds = [...new Set([...response.acceptedChangeIds, ...conflictAcceptedIds])];
      this.metaStore.markSyncChangesSynced(syncedIds);
      const pullResult = await this.syncClient.pullChanges(config, this.getStatus().lastSyncAt);
      pulledChangesCount = this.applyRemoteChanges(pullResult.changes);
      const now = new Date().toISOString();
      this.recordSyncSuccess(now, unresolvedConflicts);
      const remainingPending = this.metaStore.getPendingSyncChangesCount();
      return {
        success: true,
        syncedAt: now,
        pushedChanges: syncedIds.length,
        pulledChanges: pulledChangesCount,
        remainingPending,
        unresolvedConflicts,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown sync error';
      const now = new Date().toISOString();
      const attemptedIds = new Set(pendingChanges.map(change => change.id));
      const stillPendingIds = this.metaStore
        .listPendingSyncChanges(500)
        .map(change => change.id)
        .filter(changeId => attemptedIds.has(changeId));
      this.metaStore.markSyncChangesFailed(stillPendingIds, message);
      this.recordSyncFailure(message, now);
      return {
        success: false,
        syncedAt: null,
        error: message,
        unresolvedConflicts,
      };
    } finally {
      this.syncInProgress = false;
    }
  }

  private applyRemoteChanges(changes: RemoteSyncChange[]): number {
    if (changes.length === 0) {
      return 0;
    }
    return this.remoteChangeApplier(changes);
  }
}
