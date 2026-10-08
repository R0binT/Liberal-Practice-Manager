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

  it('rejects a local clock that is not finite or not positive', () => {
    const guard = new LocalSyncReplayGuard();
    expect(() => guard.assertValidLocalClock(Number.NaN)).toThrow('Local clock is invalid');
    expect(() => guard.assertValidLocalClock(Number.POSITIVE_INFINITY)).toThrow(
      'Local clock is invalid'
    );
    expect(() => guard.assertValidLocalClock(0)).toThrow('Local clock is invalid');
    expect(() => guard.assertValidLocalClock(-1)).toThrow('Local clock is invalid');
  });

  it('rejects a local clock that is too far in the future', () => {
    const guard = new LocalSyncReplayGuard({ maxLocalClockFutureMs: 1_000 });
    expect(() => guard.assertValidLocalClock(Date.now() + 60_000)).toThrow(
      'Local clock appears too far in the future'
    );
  });

  it('rejects an invalid generated timestamp', () => {
    const guard = new LocalSyncReplayGuard();
    const nowMs = Date.parse('2026-03-19T10:00:00.000Z');
    expect(() => guard.assertFreshTimestamp('not-a-date', nowMs)).toThrow(
      'Generated sync timestamp is invalid'
    );
  });

  it('accepts a fresh timestamp against the current clock by default', () => {
    const guard = new LocalSyncReplayGuard();
    const timestampMs = guard.assertFreshTimestamp(new Date().toISOString());
    expect(Number.isFinite(timestampMs)).toBe(true);
  });

  it('rejects a missing or blank request id', () => {
    const guard = new LocalSyncReplayGuard();
    const nowMs = Date.parse('2026-03-19T10:00:00.000Z');
    const timestamp = new Date(nowMs).toISOString();
    expect(() => guard.assertAndRememberRequestId('', timestamp, nowMs)).toThrow(
      'Sync request id is missing'
    );
    expect(() => guard.assertAndRememberRequestId('   ', timestamp, nowMs)).toThrow(
      'Sync request id is missing'
    );
  });
});
