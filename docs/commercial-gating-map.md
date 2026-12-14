# Commercial / Pro / License Gating Map

Medium-thoroughness inventory (2026-12-14). Paths relative to repo root.

## 1. Key files (access, entitlements, Pro badges, license-server)

### Shared contracts
- `packages/shared/src/types/commercial-access.ts` — `CommercialFeatureKey`, `CommercialTier`, `CommercialPaymentModel`, `CommercialAccessSnapshot`, `VIEW_FEATURE_REQUIREMENTS`
- `packages/shared/src/types/index.ts` — re-exports commercial-access

### License server package (`@practice-manager/license-server`)
- `packages/license-server/` (entire package)
- `packages/license-server/src/config.ts` — Zod env (Stripe, signing key, DB)
- `packages/license-server/src/server.ts` — Express routes
- `packages/license-server/src/services/stripe-service.ts`
- `packages/license-server/src/services/license-service.ts` — activate/verify/revoke
- `packages/license-server/src/license-key.ts`, `security.ts`, `db.ts`, `types.ts`
- `packages/license-server/README.md`
- Root scripts: `license-server:dev|build|start` in root `package.json`

### Desktop main entitlement
- `apps/desktop/src/main/adapters/security/entitlement.ts` — `ensureEntitled`, snapshot R/W meta `commercial:licenseSnapshot`, reject `offline-dev-key` when packaged
- `apps/desktop/src/main/adapters/security/index.ts` — exports
- `apps/desktop/src/main/adapters/security/__tests__/entitlement.test.ts`
- `apps/desktop/src/main/ipc/controllers/commercial.ts` — IPC get/set snapshot
- `apps/desktop/src/main/config/constants.ts` — `COMMERCIAL_GET_SNAPSHOT` / `COMMERCIAL_SET_SNAPSHOT`

### Desktop renderer license client + UI
- `apps/desktop/src/renderer/lib/commercial-access.ts` — preview/localStorage, `activateLicense` / `verifyLicense` / `startCheckout`, `VITE_LICENSE_SERVER_BASE_URL`, `VITE_OFFLINE_DEV_LICENSE_KEY`
- `apps/desktop/src/renderer/lib/__tests__/commercial-access.test.ts`
- `apps/desktop/src/renderer/routes/commercial-access-outlet.tsx` — route locks via `canAccessView`
- `apps/desktop/src/renderer/components/shared/ProBadge.tsx`
- `apps/desktop/src/renderer/components/SettingsView.tsx` — license key activate/verify/checkout UI
- Consumers: `Navigation.tsx`, `BillingView.tsx`, `QuotesView.tsx`, `SettingsView.tsx`, `layout/authenticated-layout.tsx`, `layout/dashboard-shell.tsx`, `routes/app-router.tsx`
- Preload: `apps/desktop/src/preload/preload.ts` (commercial IPC bridge)
- i18n: `apps/desktop/src/renderer/i18n/locales/en.json`, `fr.json` (`commercialAccess.*`)

### Mobile commercial
- `packages/mobile/src/lib/commercial-access-storage.ts`
- `packages/mobile/src/contexts/commercial-access-context.tsx`
- `packages/mobile/src/components/pro-badge.tsx`
- `packages/mobile/app/_layout.tsx` — `CommercialAccessProvider`
- Drawer gating: `packages/mobile/src/components/app-drawer-content.tsx`
- Settings preview: `packages/mobile/app/(main)/settings/index.tsx`
- Route gate: `packages/mobile/app/(main)/_layout.tsx`
- i18n: `packages/mobile/src/i18n/locales/en.json`, `fr.json`

### Marketing
- `landing/index.html` — pricing / "Purchase a license" CTAs

## 2. Desktop main/IPC/renderer Pro gates

### Runtime `ensureEntitled(...)` (main IPC)
| Controller | Feature |
|---|---|
| `apps/desktop/src/main/ipc/controllers/calendar.ts` | `ADVANCED_SYNC` |
| `apps/desktop/src/main/ipc/controllers/doctolib.ts` | `ADVANCED_SYNC` |
| `apps/desktop/src/main/ipc/controllers/email.ts` | `ADVANCED_SYNC` |
| `apps/desktop/src/main/ipc/controllers/sync.ts` | `ADVANCED_SYNC` |
| `apps/desktop/src/main/ipc/controllers/data.ts` | `ADVANCED_EXPORTS`, `ADVANCED_ANALYTICS` |

Free-tier defaults (`entitlement.ts`): only `CORE_PATIENTS`, `CORE_APPOINTMENTS`.

### UI / route gates
- `VIEW_FEATURE_REQUIREMENTS`: `quotes-history`→`ADVANCED_QUOTES_HISTORY`, `invoice-history`→`ADVANCED_BILLING_HISTORY`, `monthly-revenue`→`ADVANCED_ANALYTICS`, `email-config`+`reminders`→`ADVANCED_SYNC`
- Outlet + nav disable Pro routes; ProBadge on locked nav/actions
- Settings: activate/verify against license-server or offline-dev key

## 3. Mobile Pro / banners

### Commercial-tier gating
- Provider + `canAccessPath` / `canAccessViewMobile`
- ProBadge in drawer for locked items
- Dev-only commercial preview (`__DEV__`) in storage helpers

### Not Free/Pro (platform read-only — keep if product still desktop-authoritative)
- `packages/mobile/src/components/read-only-feature-banner.tsx`
- Used on `packages/mobile/app/(main)/invoice-history/index.tsx`, `quotes/index.tsx`
- Persistence message in `mobile-sqlite-persistence.ts` (invoices/quotes create/edit blocked on mobile)

## 4. Shared types
- Canonical: `packages/shared/src/types/commercial-access.ts`
- Feature keys: `core-patients`, `core-appointments`, `advanced-billing-history`, `advanced-quotes-history`, `advanced-analytics`, `advanced-exports`, `advanced-sync`
- `verificationSource`: `local-preview` | `license-server` | `offline-dev-key`

## 5. Docs / ADRs to update
- **Primary:** `docs/adr/0008-gating-commercial-free-pro.md`, `docs/adr/0016-serveur-licences-postgres-stripe.md`
- `docs/pro-license-server-checklist.md`
- Mentions: `docs/PRODUCT-EXECUTION-ROADMAP.md`, `docs/CLIENT-USER-GUIDE.md`, `docs/superpowers/02-problemes-identifies.md` (P-SEC-002 offline-dev-key), `docs/adr/README.md`
- Keep (not commercial): `docs/adr/0007-modele-securite-chiffrement.md`

## 6. Env vars / secrets

### Root `.env.example` / CI
- `VITE_OFFLINE_DEV_LICENSE_KEY` — offline Pro without server; GitHub secret in `.github/workflows/build-windows.yml`
- `VITE_LICENSE_SERVER_BASE_URL` — renderer `commercial-access.ts`
- Unrelated sync flags: `VITE_ENABLE_BACKEND_SYNC`, `EXPO_PUBLIC_ENABLE_BACKEND_SYNC`

### License-server `.env` (package README / `config.ts`)
- `DATABASE_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PRO_LIFETIME`
- `APP_PUBLIC_BASE_URL`, `LICENSE_SIGNING_KEY`, `LICENSE_SIGNING_KEY_VERSION`
- `TOKEN_TTL_SECONDS`, rate-limit vars, optional `ADMIN_API_KEY`, `PORT`, `NODE_ENV`

### Endpoints (server)
- `POST /v1/billing/checkout-session`, `/v1/billing/stripe-webhook`
- `POST /v1/licenses/activate`, `/verify`, `/admin/revoke`

## 7. Recommended removal strategy

### Delete / remove package
- Entire `packages/license-server/`
- Root workspace scripts `license-server:*`
- Stripe/signing env docs and secrets
- Landing pricing/license CTAs (or reword to open-source download)
- CI secret `VITE_OFFLINE_DEV_LICENSE_KEY` injection

### Delete / unwind gating (unlock all features)
- Main: remove `ensureEntitled` calls; delete or stub `entitlement.ts` + `commercial` IPC
- Renderer: delete/simplify `commercial-access.ts`, outlet locks, ProBadge, Settings license panel
- Mobile: remove provider/preview/ProBadge path locks (or force always-entitled snapshot)
- Shared: deprecate/remove `commercial-access.ts` types after call sites gone
- Tests/i18n keys tied to `commercialAccess` / Pro license messages
- Supersede ADRs 0008 & 0016; update checklist/roadmap/user guide

### Keep
- Local encryption / unlock / keytar / SQLCipher path (ADR 0007) — not subscription
- GDPR audit, OAuth email, PDF — feature code stays; only drop Pro checks
- Mobile invoices/quotes **platform** read-only banners (unless product changes mobile write model)
- Sync **device-binding security** (ADR 0019) — keep crypto/handshake; only remove `ADVANCED_SYNC` entitlement wrapper
- Do not confuse OAuth `offline_access` scope with offline license keys

### Suggested order
1. Force Pro/always-entitled snapshot (feature flag) → verify app unlocks
2. Strip UI badges/outlet/settings license UX
3. Remove `ensureEntitled` from IPC controllers
4. Delete license-server package + envs/CI
5. Remove shared commercial types + docs ADR supersession
6. Clean i18n / landing / worktree duplicates if present
