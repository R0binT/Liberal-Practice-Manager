import {
  SYNC_META_KEYS,
  SYNC_PROTOCOL_VERSION,
  type SyncConfig,
  type SyncHandshakeResponse,
  type SyncStatus,
} from '@practice-manager/shared';

import { isMobileBackendSyncEnabled, performSyncHandshake } from './mobile-sync-transport';

interface SyncMetaReader {
  getMetaValue(key: string): string | undefined;
  setMetaValue(key: string, value: string): void;
}

export class MobileSyncService {
  private readonly metaReader: SyncMetaReader;

  public constructor(metaReader: SyncMetaReader) {
    this.metaReader = metaReader;
  }

  private readConfigOrUndefined(): SyncConfig | undefined {
    const provider = this.metaReader.getMetaValue(SYNC_META_KEYS.provider);
    const endpointUrl = this.metaReader.getMetaValue(SYNC_META_KEYS.endpointUrl);
    const deviceId = this.metaReader.getMetaValue(SYNC_META_KEYS.deviceId);
    const authToken = this.metaReader.getMetaValue(SYNC_META_KEYS.authToken);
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

  private readNegotiatedProtocolVersion(): number | null {
    const raw = this.metaReader.getMetaValue(SYNC_META_KEYS.negotiatedProtocolVersion);
    if (raw == null || raw.trim().length === 0) {
      return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  public getStatus(): SyncStatus {
    const config = this.readConfigOrUndefined();
    const lastErrorRaw = this.metaReader.getMetaValue(SYNC_META_KEYS.lastError);
    const lastError =
      lastErrorRaw != null && lastErrorRaw.trim().length > 0 ? lastErrorRaw : undefined;
    const unresolvedRaw = this.metaReader.getMetaValue(SYNC_META_KEYS.unresolvedConflictsCount);
    const unresolvedConflicts =
      unresolvedRaw != null && unresolvedRaw.trim().length > 0
        ? Number.parseInt(unresolvedRaw, 10) || 0
        : 0;
    let state: SyncStatus['state'] = 'idle';
    if (lastError) {
      state = 'error';
    } else if (unresolvedConflicts > 0) {
      state = 'conflict';
    }
    return {
      isConfigured: config != null,
      provider: config?.provider ?? 'none',
      configSource: config != null ? 'stored' : 'none',
      lastSyncAt: this.metaReader.getMetaValue(SYNC_META_KEYS.lastSyncAt) ?? null,
      lastSuccessAt: this.metaReader.getMetaValue(SYNC_META_KEYS.lastSuccessAt) ?? null,
      lastFailureAt: this.metaReader.getMetaValue(SYNC_META_KEYS.lastFailureAt) ?? null,
      pendingChanges: 0,
      unresolvedConflicts,
      negotiatedProtocolVersion: this.readNegotiatedProtocolVersion(),
      state,
      errorMessage: lastError,
    };
  }

  public saveConfig(config: SyncConfig): SyncStatus {
    this.metaReader.setMetaValue(SYNC_META_KEYS.provider, config.provider);
    this.metaReader.setMetaValue(SYNC_META_KEYS.endpointUrl, config.endpointUrl);
    this.metaReader.setMetaValue(SYNC_META_KEYS.deviceId, config.deviceId);
    this.metaReader.setMetaValue(SYNC_META_KEYS.authToken, config.authToken);
    this.metaReader.setMetaValue(SYNC_META_KEYS.lastError, '');
    return this.getStatus();
  }

  public async runHandshake(): Promise<SyncHandshakeResponse> {
    const config = this.readConfigOrUndefined();
    const deviceId = config?.deviceId ?? 'mobile-unconfigured';
    try {
      const response = await performSyncHandshake(config, {
        deviceId,
        clientKind: 'mobile',
        protocolVersion: SYNC_PROTOCOL_VERSION,
      });
      if (response.accepted) {
        this.metaReader.setMetaValue(
          SYNC_META_KEYS.negotiatedProtocolVersion,
          String(response.protocolVersion)
        );
        this.metaReader.setMetaValue(SYNC_META_KEYS.lastError, '');
      } else {
        const reason = response.rejectionReason ?? 'Handshake rejected';
        this.metaReader.setMetaValue(SYNC_META_KEYS.lastFailureAt, new Date().toISOString());
        this.metaReader.setMetaValue(SYNC_META_KEYS.lastError, reason);
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown sync error';
      this.metaReader.setMetaValue(SYNC_META_KEYS.lastFailureAt, new Date().toISOString());
      this.metaReader.setMetaValue(SYNC_META_KEYS.lastError, message);
      throw error;
    }
  }

  public isFeatureEnabled(): boolean {
    return isMobileBackendSyncEnabled();
  }
}