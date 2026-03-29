# Sync Architecture Foundation

## Scope
- Define a safe starting point for real desktop/mobile sync.
- Keep existing local-first behavior untouched.
- Add explicit sync status/config APIs before backend rollout.

## Current implementation
- New IPC channels:
  - `sync:getStatus`
  - `sync:saveConfig`
  - `sync:trigger`
- New main service: `src/main/services/sync/sync-service.ts`
  - Persists config in DB meta keys (auth token encrypted at rest).
  - Tracks pending local changes via `sync_changes` journal table.
  - Pushes local changes (`/sync/push`) then pulls remote changes (`/sync/pull`).
  - Applies pulled patient changes to local DB with sync-capture suppression.

## Security contract
- Endpoint must be HTTPS.
- Signed request metadata headers are attached on each sync call:
  - `X-Device-Id`
  - `X-Request-Id`
  - `X-Request-Timestamp`
  - `X-Request-Signature` (HMAC-SHA256 over request metadata + body)
- Authorization uses bearer token plus per-request signature.
- Sync payloads persisted locally in `sync_changes.payload` are encrypted at rest.

## Next steps for full sync
1. Add backend API contract (changes feed + checkpoints).
2. Add per-entity change journal in local DB.
3. Implement push/pull with conflict policy:
   - default: last-write-wins at record level
   - upgrade path: field-level merge for notes/documents
4. Add auth/token refresh and device trust management.
5. Add retry/backoff and offline queue replay.
6. Add reconciliation and audit trails.
