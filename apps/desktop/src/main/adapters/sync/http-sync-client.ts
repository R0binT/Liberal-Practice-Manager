import crypto from 'node:crypto';

import {
  normalizeSyncHandshakeResponse,
  SYNC_PROTOCOL_VERSION,
  type RemoteSyncChange,
  type SyncChangeRecord,
  type SyncConfig,
  type SyncHandshakeRequest,
  type SyncHandshakeResponse,
  type SyncConflict,
} from '@practice-manager/shared';

import { LocalSyncReplayGuard } from './replay-guard';

interface SyncPushResponse {
  readonly acceptedChangeIds: number[];
  readonly conflicts?: SyncConflict[];
}

interface SyncPullResponse {
  readonly changes: RemoteSyncChange[];
}

function buildSignedHeaders(
  config: SyncConfig,
  body: string,
  replayGuard: LocalSyncReplayGuard,
  requestIdFactory: () => string = () => crypto.randomUUID()
): Record<string, string> {
  replayGuard.assertValidLocalClock();
  const requestId = requestIdFactory();
  const timestamp = new Date().toISOString();
  replayGuard.assertAndRememberRequestId(requestId, timestamp);
  const signaturePayload = `${requestId}.${timestamp}.${body}`;
  const signature = crypto
    .createHmac('sha256', config.authToken)
    .update(signaturePayload, 'utf8')
    .digest('base64');
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.authToken}`,
    'Content-Type': 'application/json',
    'X-Device-Id': config.deviceId,
    'X-Request-Id': requestId,
    'X-Request-Timestamp': timestamp,
    'X-Request-Signature': signature,
    'X-Sync-Protocol-Version': String(SYNC_PROTOCOL_VERSION),
  };
  return headers;
}

function normalizeEndpoint(endpointUrl: string): string {
  const normalized = endpointUrl.replace(/\/$/, '');
  const parsed = new URL(normalized);
  if (parsed.protocol !== 'https:') {
    throw new Error('Sync endpoint must use HTTPS');
  }
  return normalized;
}

export class HttpSyncClient {
  private readonly replayGuard: LocalSyncReplayGuard;
  private readonly requestIdFactory: () => string;

  public constructor(
    replayGuard: LocalSyncReplayGuard = new LocalSyncReplayGuard(),
    requestIdFactory: () => string = () => crypto.randomUUID()
  ) {
    this.replayGuard = replayGuard;
    this.requestIdFactory = requestIdFactory;
  }

  public async handshake(
    config: SyncConfig,
    request: SyncHandshakeRequest
  ): Promise<SyncHandshakeResponse> {
    const endpoint = normalizeEndpoint(config.endpointUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const requestBody = JSON.stringify(request);
      const signedHeaders = buildSignedHeaders(
        config,
        requestBody,
        this.replayGuard,
        this.requestIdFactory
      );
      const response = await fetch(`${endpoint}/sync/handshake`, {
        method: 'POST',
        headers: signedHeaders,
        body: requestBody,
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Sync handshake failed with status ${response.status}`);
      }
      const parsed: unknown = await response.json();
      return normalizeSyncHandshakeResponse(parsed);
    } finally {
      clearTimeout(timeout);
    }
  }

  public async pushChanges(
    config: SyncConfig,
    changes: SyncChangeRecord[]
  ): Promise<SyncPushResponse> {
    const endpoint = normalizeEndpoint(config.endpointUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const requestBody = JSON.stringify({
        deviceId: config.deviceId,
        changes,
      });
      const signedHeaders = buildSignedHeaders(
        config,
        requestBody,
        this.replayGuard,
        this.requestIdFactory
      );
      const response = await fetch(`${endpoint}/sync/push`, {
        method: 'POST',
        headers: signedHeaders,
        body: requestBody,
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Sync push failed with status ${response.status}`);
      }
      const parsed = (await response.json()) as Partial<SyncPushResponse>;
      return {
        acceptedChangeIds: Array.isArray(parsed.acceptedChangeIds) ? parsed.acceptedChangeIds : [],
        conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  public async pullChanges(
    config: SyncConfig,
    since: string | null
  ): Promise<{ changes: RemoteSyncChange[] }> {
    const endpoint = normalizeEndpoint(config.endpointUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const requestBody = JSON.stringify({
        deviceId: config.deviceId,
        since,
      });
      const signedHeaders = buildSignedHeaders(
        config,
        requestBody,
        this.replayGuard,
        this.requestIdFactory
      );
      const response = await fetch(`${endpoint}/sync/pull`, {
        method: 'POST',
        headers: signedHeaders,
        body: requestBody,
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Sync pull failed with status ${response.status}`);
      }
      const parsed = (await response.json()) as Partial<SyncPullResponse>;
      return {
        changes: Array.isArray(parsed.changes) ? parsed.changes : [],
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
