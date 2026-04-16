import { LocalSyncReplayGuard } from '../replay-guard';

describe('LocalSyncReplayGuard', () => {
  it('rejects duplicate request id inside replay window', () => {
    const guard = new LocalSyncReplayGuard({
      replayWindowMs: 1_000,
      maxTimestampSkewMs: 1_000,
    });
    const nowMs = Date.parse('2026-03-19T10:00:00.000Z');
    const timestamp = new Date(nowMs).toISOString();
    guard.assertAndRememberRequestId('req-1', timestamp, nowMs);
    expect(() => guard.assertAndRememberRequestId('req-1', timestamp, nowMs + 10)).toThrow(
      'Duplicate sync request id detected in replay window'
    );
  });

  it('allows request id again after replay window expires', () => {
    const guard = new LocalSyncReplayGuard({
      replayWindowMs: 1_000,
      maxTimestampSkewMs: 10_000,
    });
    const nowMs = Date.parse('2026-03-19T10:00:00.000Z');
    guard.assertAndRememberRequestId('req-1', new Date(nowMs).toISOString(), nowMs);
    const futureMs = nowMs + 1_001;
    guard.assertAndRememberRequestId('req-1', new Date(futureMs).toISOString(), futureMs);
  });

  it('rejects stale timestamp outside skew window', () => {
    const guard = new LocalSyncReplayGuard({
      maxTimestampSkewMs: 500,
    });
    const nowMs = Date.parse('2026-03-19T10:00:00.000Z');
    const staleTimestamp = new Date(nowMs - 5_000).toISOString();
    expect(() => guard.assertAndRememberRequestId('req-2', staleTimestamp, nowMs)).toThrow(
      'Generated sync timestamp is outside allowed skew window'
    );
  });

  it('rejects obviously invalid local clock', () => {
    const guard = new LocalSyncReplayGuard();
    expect(() => guard.assertValidLocalClock(Date.parse('2010-01-01T00:00:00.000Z'))).toThrow(
      'Local clock is too far in the past for sync signing'
    );
  });
});
