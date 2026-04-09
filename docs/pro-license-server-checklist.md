# Pro License Server Deployment Checklist

## Infrastructure

- Provision a managed PostgreSQL instance.
- Deploy `@practice-manager/license-server` behind HTTPS.
- Configure environment variables from `packages/license-server/README.md`.
- Restrict admin endpoints with `ADMIN_API_KEY` and network rules.

## Stripe

- Create a one-time Price for Pro lifetime.
- Set `STRIPE_PRICE_ID_PRO_LIFETIME`.
- Configure webhook endpoint `/v1/billing/stripe-webhook`.
- Subscribe to `checkout.session.completed`.
- Store webhook secret in `STRIPE_WEBHOOK_SECRET`.

## Desktop Integration

- Set `VITE_LICENSE_SERVER_BASE_URL` in renderer environment.
- Open checkout from Settings, then activate key in app.
- Validate `verify` refresh in normal usage and app restart.

## Security & Abuse Prevention

- Rotate `LICENSE_SIGNING_KEY` periodically with `LICENSE_SIGNING_KEY_VERSION`.
- Monitor repeated activation failures and rate-limit hits.
- Review `audit_events` table for suspicious activity.
- Run DB backups and point-in-time recovery on PostgreSQL.

## Validation

- Happy path: checkout -> webhook -> key generation -> activation -> verify.
- Failure path: invalid key, revoked key, token tampering, device mismatch.
- Operational path: DB restart, API restart, webhook retry behavior.
