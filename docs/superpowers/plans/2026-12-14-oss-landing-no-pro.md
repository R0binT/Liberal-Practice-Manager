# OSS Landing + Remove Pro Gating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a bilingual open-source product landing on GitHub Pages and remove all Free/Pro license gating from desktop, mobile, shared, and docs.

**Architecture:** Deploy static `landing/` via GitHub Actions Pages. Strip commercial entitlement at IPC/UI layers and delete `packages/license-server`. Keep local encryption and mobile platform read-only banners.

**Tech Stack:** Static HTML/CSS/JS (Tailwind CDN), Electron/React desktop, Expo mobile, npm workspaces, GitHub Actions Pages.

## Global Constraints

- No Free/Pro, license keys, Stripe, or paid CTAs anywhere user-facing.
- MIT license remains; CTAs point to Releases + GitHub.
- Repo becomes public; Pages serves `landing/` only.
- Do not weaken app passphrase / encryption.
- Prefer delete dead commercial code over leaving always-true stubs.

---

## Task 1: Spec + inventory already on disk

**Files:** `docs/superpowers/specs/2026-12-14-oss-landing-no-pro-design.md`, `docs/commercial-gating-map.md`

- [ ] Confirm design + map present
- [ ] Commit docs if not yet committed

## Task 2: Landing — strip paid + fix URLs + assets

**Files:** `landing/index.html`, `landing/assets/*` (as needed)

- [ ] Remove `#pricing` section, nav “Get a license”, hero license CTA, schema.org paid offers if any
- [ ] Rewrite i18n strings: open-source / free for everyone; no Pro
- [ ] Point all GitHub links to `https://github.com/R0binT/Liberal-practice-manager` (+ `/releases`)
- [ ] Ensure logo/screenshots resolve on Pages (copy into `landing/assets/` if needed)
- [ ] Smoke-open `landing/index.html` locally or via simple static check
- [ ] Commit

## Task 3: GitHub Pages workflow + repo public + homepage

**Files:** `.github/workflows/pages.yml`, repo settings via `gh`

- [ ] Add workflow: checkout → upload `landing` → deploy-pages
- [ ] `gh repo edit --visibility public` (confirm)
- [ ] Enable Pages (build from Actions)
- [ ] Set homepage URL
- [ ] Commit workflow; push; verify Pages URL

## Task 4: Desktop — remove entitlement IPC gates

**Files:** `apps/desktop/src/main/adapters/security/entitlement.ts` (delete), tests, `ipc/controllers/{calendar,doctolib,email,sync,data,commercial}.ts`, `ipc/index.ts`, `preload/preload.ts`, `config/constants.ts`

- [ ] Remove `ensureEntitled` calls and commercial controller registration
- [ ] Delete entitlement + commercial controller modules
- [ ] Update/remove related unit tests
- [ ] Run focused Jest for affected IPC tests
- [ ] Commit

## Task 5: Desktop renderer — remove Pro UI

**Files:** `commercial-access.ts`, `commercial-access-outlet.tsx`, `ProBadge.tsx`, `SettingsView.tsx`, `Navigation.tsx`, billing/quotes views, `app-router.tsx`, i18n en/fr, layout files

- [ ] Remove outlet locks / ProBadge / license settings panel
- [ ] Simplify router so all feature routes are open
- [ ] Clean i18n commercial strings or leave unused keys removed
- [ ] Update renderer tests
- [ ] Commit

## Task 6: Mobile — remove commercial tier

**Files:** commercial-access context/storage, `pro-badge.tsx`, drawer, `(main)/_layout.tsx`, settings preview, i18n

- [ ] Remove provider and path locks; keep platform read-only banners
- [ ] Update mobile screens/tests as needed
- [ ] Commit

## Task 7: Shared + delete license-server + env/CI

**Files:** `packages/shared/src/types/commercial-access.ts`, `packages/license-server/**` (delete), root `package.json`, `.env.example`, `.github/workflows/build-windows.yml`

- [ ] Delete license-server package and workspace scripts
- [ ] Remove commercial-access exports once unused
- [ ] Strip license env vars from `.env.example` and CI
- [ ] `npm install` / workspace sanity
- [ ] Commit

## Task 8: Docs ADR/README/user guide alignment

**Files:** ADR 0008, 0016, README adr index, `CLIENT-USER-GUIDE.md`, `pro-license-server-checklist.md`, README root, product roadmap mentions

- [ ] Mark commercial ADRs superseded; document OSS model
- [ ] Remove Free/Pro from user-facing docs
- [ ] Commit

## Task 9: Verification + push

- [ ] `npm test` (or focused suites) + lint on touched areas
- [ ] Push `master`; confirm Pages deploy; confirm repo public
