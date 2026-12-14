import { normalizeSyncHandshakeResponse, SYNC_PROTOCOL_VERSION } from '@practice-manager/shared';

describe('normalizeSyncHandshakeResponse', () => {
  it('returns rejected response for non-object payloads', () => {
    const result = normalizeSyncHandshakeResponse(null);
    expect(result.accepted).toBe(false);
    expect(result.protocolVersion).toBe(SYNC_PROTOCOL_VERSION);
  });

  it('parses accepted handshake payloads', () => {
    const result = normalizeSyncHandshakeResponse({
      protocolVersion: 1,
      serverTime: '2026-01-01T00:00:00.000Z',
      accepted: true,
      capabilities: ['push', 'pull'],
    });
    expect(result.accepted).toBe(true);
    expect(result.capabilities).toEqual(['push', 'pull']);
  });
});