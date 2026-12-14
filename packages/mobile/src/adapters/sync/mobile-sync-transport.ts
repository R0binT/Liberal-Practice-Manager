import {
  normalizeSyncHandshakeResponse,
  SYNC_PROTOCOL_VERSION,
  type SyncConfig,
  type SyncHandshakeRequest,
  type SyncHandshakeResponse,
} from '@practice-manager/shared';

export const isMobileBackendSyncEnabled = (): boolean =>
  (process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC ?? '').trim() === '1';

/**
 * Performs Sync 1.0 handshake. Uses HTTPS backend when configured; otherwise returns a local stub.
 */
export const performSyncHandshake = async (
  config: SyncConfig | undefined,
  request: SyncHandshakeRequest
): Promise<SyncHandshakeResponse> => {
  if (config == null) {
    return {
      protocolVersion: SYNC_PROTOCOL_VERSION,
      serverTime: new Date().toISOString(),
      accepted: false,
      rejectionReason: 'Sync is not configured',
    };
  }
  if (!isMobileBackendSyncEnabled()) {
    return {
      protocolVersion: SYNC_PROTOCOL_VERSION,
      serverTime: new Date().toISOString(),
      accepted: true,
      capabilities: ['handshake-local-stub'],
    };
  }
  const endpoint = config.endpointUrl.replace(/\/$/, '');
  const parsed = new URL(endpoint);
  if (parsed.protocol !== 'https:') {
    throw new Error('Sync endpoint must use HTTPS');
  }
  const response = await fetch(`${endpoint}/sync/handshake`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.authToken}`,
      'Content-Type': 'application/json',
      'X-Device-Id': config.deviceId,
      'X-Sync-Protocol-Version': String(SYNC_PROTOCOL_VERSION),
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error(`Sync handshake failed with status ${response.status}`);
  }
  const body: unknown = await response.json();
  return normalizeSyncHandshakeResponse(body);
};