const DEFAULT_REPLAY_WINDOW_MS = 5 * 60 * 1_000;
const DEFAULT_MAX_TIMESTAMP_SKEW_MS = 60 * 1_000;
const DEFAULT_MIN_VALID_EPOCH_MS = Date.parse('2020-01-01T00:00:00.000Z');
const DEFAULT_MAX_LOCAL_CLOCK_FUTURE_MS = 10 * 60 * 1_000;

export interface ReplayGuardOptions {
  readonly replayWindowMs?: number;
  readonly maxTimestampSkewMs?: number;
  readonly minValidEpochMs?: number;
  readonly maxLocalClockFutureMs?: number;
}

interface SeenRequestRecord {
  readonly expiresAtMs: number;
}

export class LocalSyncReplayGuard {
  private readonly replayWindowMs: number;
  private readonly maxTimestampSkewMs: number;
  private readonly minValidEpochMs: number;
  private readonly maxLocalClockFutureMs: number;
  private readonly seenRequestIds = new Map<string, SeenRequestRecord>();

  public constructor(options: ReplayGuardOptions = {}) {
    this.replayWindowMs = options.replayWindowMs ?? DEFAULT_REPLAY_WINDOW_MS;
    this.maxTimestampSkewMs = options.maxTimestampSkewMs ?? DEFAULT_MAX_TIMESTAMP_SKEW_MS;
    this.minValidEpochMs = options.minValidEpochMs ?? DEFAULT_MIN_VALID_EPOCH_MS;
    this.maxLocalClockFutureMs = options.maxLocalClockFutureMs ?? DEFAULT_MAX_LOCAL_CLOCK_FUTURE_MS;
  }

  public assertValidLocalClock(nowMs: number = Date.now()): void {
    if (!Number.isFinite(nowMs) || nowMs <= 0) {
      throw new Error('Local clock is invalid');
    }
    if (nowMs < this.minValidEpochMs) {
      throw new Error('Local clock is too far in the past for sync signing');
    }
    const nowWallClockMs = Date.now();
    if (nowMs - nowWallClockMs > this.maxLocalClockFutureMs) {
      throw new Error('Local clock appears too far in the future');
    }
  }

  public assertFreshTimestamp(timestampIso: string, nowMs: number = Date.now()): number {
    this.assertValidLocalClock(nowMs);
    const timestampMs = Date.parse(timestampIso);
    if (!Number.isFinite(timestampMs)) {
      throw new Error('Generated sync timestamp is invalid');
    }
    const skewMs = Math.abs(nowMs - timestampMs);
    if (skewMs > this.maxTimestampSkewMs) {
      throw new Error('Generated sync timestamp is outside allowed skew window');
    }
    return timestampMs;
  }

  public assertAndRememberRequestId(
    requestId: string,
    timestampIso: string,
    nowMs: number = Date.now()
  ): void {
    if (!requestId || requestId.trim().length === 0) {
      throw new Error('Sync request id is missing');
    }
    this.pruneExpired(nowMs);
    if (this.seenRequestIds.has(requestId)) {
      throw new Error('Duplicate sync request id detected in replay window');
    }
    this.assertFreshTimestamp(timestampIso, nowMs);
    this.seenRequestIds.set(requestId, {
      expiresAtMs: nowMs + this.replayWindowMs,
    });
  }

  private pruneExpired(nowMs: number): void {
    for (const [requestId, record] of this.seenRequestIds) {
      if (record.expiresAtMs <= nowMs) {
        this.seenRequestIds.delete(requestId);
      }
    }
  }
}
