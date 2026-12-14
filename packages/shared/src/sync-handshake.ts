import { SYNC_PROTOCOL_VERSION, type SyncHandshakeResponse } from './types/sync';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Normalizes a handshake HTTP JSON body into {@link SyncHandshakeResponse}.
 */
export const normalizeSyncHandshakeResponse = (raw: unknown): SyncHandshakeResponse => {
  if (!isRecord(raw)) {
    return {
      protocolVersion: SYNC_PROTOCOL_VERSION,
      serverTime: new Date().toISOString(),
      accepted: false,
      rejectionReason: 'Invalid handshake payload',
    };
  }
  const protocolVersion =
    typeof raw.protocolVersion === 'number' && Number.isFinite(raw.protocolVersion)
      ? raw.protocolVersion
      : SYNC_PROTOCOL_VERSION;
  const serverTime =
    typeof raw.serverTime === 'string' && raw.serverTime.trim().length > 0
      ? raw.serverTime
      : new Date().toISOString();
  const accepted = raw.accepted === true;
  const capabilities = Array.isArray(raw.capabilities)
    ? raw.capabilities.filter((entry): entry is string => typeof entry === 'string')
    : undefined;
  const rejectionReason =
    typeof raw.rejectionReason === 'string' && raw.rejectionReason.trim().length > 0
      ? raw.rejectionReason
      : undefined;
  return {
    protocolVersion,
    serverTime,
    accepted,
    capabilities,
    rejectionReason,
  };
};