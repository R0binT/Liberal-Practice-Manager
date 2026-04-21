export type SyncProvider = 'none' | 'http-backend';
export type SyncEntityType = 'patient' | 'billing_session' | 'invoice' | 'quote' | 'practitioner';
export type SyncOperation = 'create' | 'update' | 'delete';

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
  readonly pendingChanges: number;
  readonly state: 'idle' | 'syncing' | 'error';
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
}
