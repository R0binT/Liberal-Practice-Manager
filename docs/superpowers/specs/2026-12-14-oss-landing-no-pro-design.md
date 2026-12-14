# Design: Open-source landing + remove commercial Pro gating

**Date:** 2026-12-14  
**Status:** Approved (user: full autonomy)  
**Repo:** `R0binT/Liberal-practice-manager` (to become public)

## Goals

1. Ship a practitioner-facing GitHub Pages site (FR/EN) with CTA to GitHub Releases.
2. Make the product fully free/open-source: remove Free/Pro tiers, license keys, Stripe/license-server, and all entitlement locks so every feature is available to everyone.
3. Keep local security (app passphrase / encryption) and non-commercial mobile platform read-only rules.

## Non-goals

- Changing encryption / unlock / GDPR audit core.
- Reworking mobile desktop-authoritative read-only invoice/quote banners.
- Building a new marketing site framework (reuse `landing/`).

## Landing (GitHub Pages)

### Source of truth

- Evolve existing `landing/index.html` (already FR/EN via `data-i18n`, Tailwind CDN, Fraunces/Source Sans).
- Deploy **only** `landing/` contents to GitHub Pages via Actions (clean site root URL).
- Do **not** publish the whole `docs/` tree as the Pages root.

### Content rules

- Hero: brand name dominant, one headline, one short support line, primary CTA **Download** → Releases, secondary → GitHub repo.
- Features, privacy/local-data, FAQ, MIT footer.
- **Remove** pricing section, “Purchase a license”, Free/Pro copy, license-key CTAs.
- Fix repo URLs from any old `Practice-Manager-Project/...` to `https://github.com/R0binT/Liberal-practice-manager` (and `/releases`).
- Reuse `assets/logo.png` and selected screenshots under `landing/assets/` (copied or relative paths that work on Pages).

### Ops

- Repo visibility: **public**.
- Enable GitHub Pages (Actions deploy).
- Set repository `homepage` to the Pages URL.
- Workflow: `.github/workflows/pages.yml` uploading `landing/` artifact.

## Product: remove commercial gating

### Delete

- Entire `packages/license-server/`.
- Root scripts `license-server:*` and workspace entry if present.
- Desktop: `entitlement.ts` (+ tests), `ipc/controllers/commercial.ts`, commercial IPC constants/preload bridge.
- Renderer: ProBadge, commercial-access-outlet locks, license activate/verify/checkout UI in Settings, commercial i18n keys usage.
- Mobile: commercial-access context/storage, ProBadge, tier-based route/drawer locks, settings commercial preview.
- Env: `VITE_OFFLINE_DEV_LICENSE_KEY`, `VITE_LICENSE_SERVER_BASE_URL`, Stripe/signing keys docs; remove CI injection of offline license key.
- Shared commercial types / `VIEW_FEATURE_REQUIREMENTS` once unused — delete file or reduce to no-op only if something still imports; prefer delete and fix call sites.
- Supersede ADRs `0008`, `0016` and retire `docs/pro-license-server-checklist.md` (mark superseded / remove checklist).

### Unlock behavior

- Remove every `ensureEntitled(...)` call in calendar, doctolib, email, sync, data controllers.
- Routes formerly Pro-only (invoice history, quotes history, monthly revenue, email config, reminders, sync, Doctolib) are always reachable.
- Navigation shows no Pro badges / disabled-for-tier states.

### Keep

- Local encryption / app lock (ADR 0007).
- Sync device binding (security handshake).
- Mobile `read-only-feature-banner` for platform limits (not a paid tier).

## Inventory reference

See `docs/commercial-gating-map.md` for file-level inventory (working map from exploration).

## Success criteria

- [ ] Pages live at `https://r0bint.github.io/Liberal-practice-manager/` (or equivalent Pages URL) with no paid CTA.
- [ ] App builds; no license-server package; no entitlement rejects on advanced features.
- [ ] Desktop/mobile UI has no Pro badge / license activation flows.
- [ ] README / user guide / ADRs reflect MIT OSS, no Free/Pro product model.
- [ ] Changes committed and pushed to `master`.
