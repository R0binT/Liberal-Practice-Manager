# License Server

Server for Pro key sales and activation.

## Environment

Create `.env` in this package:

```bash
NODE_ENV=development
PORT=8787
DATABASE_URL=postgres://postgres:postgres@localhost:5432/lpm_license
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ID_PRO_LIFETIME=price_...
APP_PUBLIC_BASE_URL=https://your-frontend-host
LICENSE_SIGNING_KEY=replace-with-very-long-random-secret
LICENSE_SIGNING_KEY_VERSION=v1
TOKEN_TTL_SECONDS=3600
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_ACTIVATE=20
RATE_LIMIT_MAX_VERIFY=90
ADMIN_API_KEY=replace-with-random-admin-key
```

## Run

```bash
npm run dev -w @practice-manager/license-server
```

## Endpoints

- `POST /v1/billing/checkout-session`
- `POST /v1/billing/stripe-webhook`
- `POST /v1/licenses/activate`
- `POST /v1/licenses/verify`
- `POST /v1/licenses/admin/revoke`
