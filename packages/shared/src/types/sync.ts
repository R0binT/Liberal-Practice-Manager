/** Wire contract for Sync 1.0 handshake, push, and pull payloads. */
export const SYNC_PROTOCOL_VERSION = 1 as const;

export type SyncClientKind = 'desktop' | 'mobile';

export type SyncProvider = 'none' | 'http-backend';
export type SyncEntityType = 'patient' | 'billing_session' | 'invoice' | 'quote' | 'practitioner';
export type SyncOperation = 'create' | 'update' | 'delete';

export interface SyncHandshakeRequest {
  readonly deviceId: string;
  readonly clientKind: SyncClientKind;
  readonly protocolVersion: number;
}

export interface SyncHandshakeResponse {
  readonly protocolVersion: number;
  readonly serverTime: string;
  readonly accepted: boolean;
  readonly capabilities?: readonly string[];
  readonly rejectionReason?: string;
}

export interface SyncConflict {
  readonly changeId: number;
  readonly serverUpdatedAt?: string;
}

export type SyncConflictResolution = 'keep_local' | 'accept_remote';

export interface SyncChangeRecord {
  readonly id: number;
  readonly entityType: SyncEntityType;
  readonly entityId: string;
  readonly operation: SyncOperation;
  readonly payload?: Record<string, unknown>;
  readonly baseUpdatedAt?: string;
  readonly occurredAt: string;
  readonly attemptCount: number;
}

export interface RemoteSyncChange {
  readonly changeId: string;
  readonly entityType: SyncEntityType;
  readonly entityId: string;
  readonly operation: SyncOperation;
  readonly payload?: Record<string, unknown>;
  readonly updatedAt?: string;
}

export interface SyncStatus {
  readonly isConfigured: boolean;
  readonly provider: SyncProvider;
  readonly configSource: 'none' | 'stored' | 'env';
  readonly lastSyncAt: string | null;
  readonly lastSuccessAt: string | null;
  readonly lastFailureAt: string | null;
  readonly pendingChanges: number;
  readonly unresolvedConflicts: number;
  readonly negotiatedProtocolVersion: number | null;
  readonly state: 'idle' | 'syncing' | 'error' | 'conflict';
  readonly errorMessage?: string;
}

export interface SyncConfig {
  readonly provider: Exclude<SyncProvider, 'none'>;
  readonly endpointUrl: string;
  readonly deviceId: string;
  readonly authToken: string;
}

export interface TriggerSyncResult {
  readonly success: boolean;
  readonly syncedAt: string | null;
  readonly error?: string;
  readonly pushedChanges?: number;
  readonly pulledChanges?: number;
  readonly remainingPending?: number;
  readonly unresolvedConflicts?: number;
}
