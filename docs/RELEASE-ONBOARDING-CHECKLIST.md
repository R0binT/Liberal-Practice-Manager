# Release And Onboarding Checklist

## Pre-release checks
- Run `npm run lint`
- Run `npx tsc -p tsconfig.json --noEmit`
- Run `npm run test:ci`
- Run `npm run make:win:ci` on CI

## Security checks
- Confirm app lock/auth flow works on clean profile.
- Confirm DB migration encrypts legacy plaintext values.
- Confirm unlock required before sensitive IPC operations.

## Product checks
- Smoke test key paths:
  - patient CRUD
  - billing session CRUD
  - invoice/quote generation and save
  - GDPR export/delete and retention
  - email config and send test

## Onboarding notes
- First launch: user must initialize security from auth screen.
- If app is locked, normal UI is intentionally hidden.
- Sync requires explicit endpoint/token configuration.
