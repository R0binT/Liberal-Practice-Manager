# UI modernization: subagents, PRs, reviews, coverage, merge

This playbook turns the UI refresh into **parallel, reviewable PRs**. Use it with Cursor **Task** subagents (or humans). Subagents do not push to GitHub by themselves; you (or CI) run `git push` and `gh pr create`.

## Principles

1. **One concern per PR** — tooling, shell, primitives, then vertical view slices.
2. **Merge order is strict** — later PRs rebase onto `master` after earlier merges.
3. **Cross-review** — each PR gets a reviewer “role” from another track (see matrix).
4. **Quality gate** — `npm run check:all` green before merge; extend tests when adding logic.

## Branch and PR map

| Step | Branch                        | Title (suggested)                                                   | Depends on |
| ---- | ----------------------------- | ------------------------------------------------------------------- | ---------- |
| 0    | `docs/ui-playbook`            | docs: UI modernization playbook                                     | —          |
| 1    | `feat/ui-tailwind-foundation` | feat(renderer): Tailwind, aliases, cn, UI Button, dark class sync   | —          |
| 2    | `feat/ui-app-shell`           | feat(renderer): shell layout + Navigation styling via design system | 1          |
| 3    | `feat/ui-shared-primitives`   | feat(renderer): migrate Modal, forms, tables to tokens / Tailwind   | 1, 2       |
| 4    | `feat/ui-views-patients`      | feat(renderer): Patients + detail + appointment modals UI           | 3          |
| 5    | `feat/ui-views-billing`       | feat(renderer): Billing, quotes, invoice history UI                 | 3          |
| 6    | `feat/ui-views-settings`      | feat(renderer): Settings, GDPR, email config UI                     | 3          |

Adjust granularity if files conflict; **never** let two open PRs heavily edit the same file.

## Subagent prompt templates (copy into Cursor Task)

Use **explore** for read-only audits; **generalPurpose** for implementation; **generalPurpose** + `readonly: true` for review.

### Agent A — PR1 foundation (after checkout `feat/ui-tailwind-foundation`)

```text
Repository: Liberal Practice Manager (Electron + React + Vite renderer).
Goal: Land Tailwind 3 + PostCSS on the renderer only; add @/* alias; add src/renderer/lib/utils.ts (cn); add src/renderer/components/ui/button.tsx (cva + Radix Slot); sync documentElement classes dark + dark-mode via applyDarkModeToDocument; wire tailwind layers in src/renderer/styles/index.css after design-system import; update App error/loading fallbacks to use Tailwind + UI Button.
Constraints: Do not change business logic or IPC. Run npm run check:all. Commit with conventional commits.
Output: Diff summary, any follow-ups, and the exact gh pr create command.
```

### Agent B — PR2 shell (`feat/ui-app-shell`, rebase on master after PR1 merge)

```text
Goal: Refine sidebar + main chrome using Tailwind and existing CSS variables; reduce inline styles in App.tsx shell; preserve responsive sidebar behavior in index.css.
Constraints: No feature changes; dark mode must still work. Run npm run check:all.
Output: Diff summary + gh pr create command.
```

### Agent C — PR3 primitives (`feat/ui-shared-primitives`)

```text
Goal: Migrate shared components under src/renderer/components/shared/ and modals to use design tokens + Tailwind where safe; delete dead CSS only when replaced.
Constraints: Visual parity unless fixing an obvious bug; add tests if you extract logic. Run npm run check:all.
```

### Agent D / E / F — PR4–6 views

```text
Goal: (Pick one view group) Apply the same token/Tailwind patterns as primitives; keep i18n keys; no API changes.
Run npm run check:all; add tests for any new pure functions.
```

### Review subagent (readonly)

```text
Readonly PR review for branch <name> against master. List findings as BLOCKER / HIGH / MEDIUM / LOW / NIT with file paths. Focus: a11y, dark mode, regression risk, test gaps. Do not write code.
```

## Cross-review matrix

| PR  | Author track | Reviewer (another subagent or human)  |
| --- | ------------ | ------------------------------------- |
| 1   | A            | B or C (shell/primitives perspective) |
| 2   | B            | A + D                                 |
| 3   | C            | B + E                                 |
| 4   | D            | C + F                                 |
| 5   | E            | C + D                                 |
| 6   | F            | C + E                                 |

After review, the **author** applies BLOCKER/HIGH on the **same branch** and pushes; optional short re-review on the delta.

## Opening PRs (GitHub CLI)

Replace `OWNER/REPO` if needed.

```bash
git checkout -b feat/ui-tailwind-foundation
# ... commit work ...
git push -u origin feat/ui-tailwind-foundation
gh pr create --base master --title "feat(renderer): Tailwind foundation + UI Button" --body "## Summary
- Tailwind + PostCSS for renderer
- @ alias, cn(), shadcn-style Button
- dark + dark-mode sync for Tailwind darkMode

## Test plan
- [ ] npm run check:all
- [ ] Manual: toggle dark mode in Settings
"
```

Repeat per branch after rebase.

## Merge order

1. Merge **PR1** (foundation) first.
2. Rebase **PR2** onto updated `master`, merge.
3. **PR3** rebase, merge.
4. **PR4–6** can run in parallel **before** merge only if they touch disjoint files; otherwise merge sequentially (patients → billing → settings).

```bash
git checkout master
git pull
git merge --no-ff feat/ui-tailwind-foundation -m "Merge UI Tailwind foundation"
```

Resolve conflicts preferring **newer token/Tailwind** patterns while keeping behavior.

## Coverage gate

- Global: `npm run test:ci` (Jest with coverage).
- Renderer utilities: `src/renderer/lib/utils.ts` is in `collectCoverageFrom`; add paths when new testable modules ship.
- UI JSX: prefer tests on **extracted logic** (formatters, hooks), not snapshot dumps of entire views.

## What “subagents” mean in Cursor

- **Task → explore**: locate patterns, file lists.
- **Task → generalPurpose**: implement a single PR scope.
- **Task → generalPurpose (readonly)**: PR review narrative.
- **Task → shell**: run `npm run check:all`, `gh` commands, rebases (when you allow writes).

They **do not** replace GitHub permissions: you still **push**, **open PRs**, and **merge**.

## Current repo status

**PR1 (foundation):** Tailwind, PostCSS, `components.json`, `@/*` alias, `cn`, `dark-mode-dom`, UI `Button`, fallbacks, Jest coverage for `utils.ts`.

**PR2 (shell, on `master` after foundation):** `#app` uses Tailwind flex layout (duplicate `#app` rules removed from `index.css`); sidebar nav scroll uses `min-h-0 flex-1 overflow-y-auto`; `#main-content` has `app-main` so the gradient background applies.

**PR3 (shared primitives):** Shared `Button` wraps the UI `Button` (Tailwind + tokens); `Modal` has dialog a11y (`role`, `aria-modal`, `aria-labelledby`) and drops circular imports in `ConfirmDialog`; forms / `EmptyState` use `cn()`; `ConsentCheckbox` uses Tailwind instead of inline styles; UI `Button` merges `className` with `buttonVariants` correctly.

**PR4 (views — primary actions):** Raw `btn btn-*` usage in screens and modals is replaced with shared `<Button variant size />` (patients, appointments, billing, quotes, invoices, GDPR, practitioner, calendar nav, email, settings data/sync, detail modals).

**PR5 (shell polish + CSS cleanup):** Shared `Button` adds `variant="sidebarLock"` (native `sidebar-lock-btn`); calendar “see all” uses shared `Button`; modal × controls use UI `Button` (ghost + icon) with `modal-close` styling; legacy `.btn` / `.btn-*` / `.btn-small` rules and dark-mode `.btn` overrides removed—selectors retarget `button` where layout helpers still apply (auth card, empty state, view mode toggles, modal footer, signature preview).

**PR6 (RichTextEditor toolbar):** Shared `Button` gains `size="icon"` (maps to UI `icon`); `RichTextEditor` bold control uses `variant="secondary"` + `size="icon"` with `h-8 w-8`; removed `.rich-text-editor-toolbar-btn` from `index.css`.

**PR7 (Navigation Tailwind):** `Navigation` sidebar items now use Tailwind-based styling with an explicit active indicator (reduced reliance on `.sidebar-nav-item` CSS).

**PR8 (Modal overlay Tailwind):** `.modal-overlay` is now styled with Tailwind utilities (fixed backdrop, blur, padding, z-index) and its global CSS block was removed; all current modal implementations were updated to use the Tailwind classes.

**PR9 (mobile token alignment):** `packages/mobile` now uses a shared `app/theme.ts` token layer (light/dark colors, spacing, radius) and applies it to the Expo Router layout + initial screens.

**PR10 (nav CSS cleanup):** Removed legacy `.sidebar-nav-item*` and related reduced-motion/mobile overrides from `index.css` that became unused after Tailwind navigation item migration.

**PR11 (scrollbar polish):** Added compact cross-browser scrollbar styling (thin track/thumb) with a dark-sidebar override so overflow areas feel less heavy in small windows.

**PR12 (mobile drawer recovery):** Restored responsive sidebar drawer behavior in `App.tsx` (viewport state, hamburger toggle, backdrop close, Escape close, and auto-close on navigation) so navigation remains accessible on narrow windows.

**PR13 (drawer scroll lock):** Added explicit mobile rule to freeze `.app-main` scrolling while the sidebar drawer is open, preventing background movement behind the overlay.

**PR14 (drawer a11y polish):** Added `aria-expanded`/`aria-controls` on the mobile menu toggle, linked sidebar with a stable `id`, and improved backdrop close control labeling.

**PR15 (nav section Tailwind cleanup):** Migrated sidebar group header + divider styling in `Navigation.tsx` to Tailwind utilities and removed corresponding legacy CSS selectors.

**PR16 (nav structure Tailwind cleanup):** Migrated remaining sidebar nav container/group/list spacing/layout styles to Tailwind classes in `Navigation.tsx` and removed `.sidebar-nav*` CSS rules from `index.css`.

**PR17 (legacy nav CSS removal):** Removed unused global `nav` and `.nav-btn*` legacy rules from `index.css` now that sidebar/navigation styling is fully component-driven.

**PR18 (shell CSS dead-code cleanup):** Removed unused shell-era selectors (`.sidebar-icon-btn*`, `.app-menu-toggle--sidebar-expand`, `.app-menu-toggle__expand`, `.app--sidebar-collapsed-desktop`) that are no longer referenced.

**PR19 (mobile menu toolbar Tailwind):** Migrated narrow-viewport toolbar + hamburger button from `app-main-toolbar` / `app-menu-toggle` CSS to Tailwind utilities in `App.tsx`; removed corresponding rules from `index.css` and redundant dark-mode overrides in `settings.css`.

**PR20 (drawer backdrop Tailwind):** Mobile sidebar overlay is now Tailwind-styled in `App.tsx` (only mounted when the viewport is narrow) with open/close opacity + pointer-events; removed `.sidebar-backdrop` rules from `index.css`.

**PR21 (sidebar shell + brand Tailwind):** Sidebar `<aside>` layout, mobile fixed drawer transforms, brand header, and footer spacing moved to Tailwind in `App.tsx`; removed base `.sidebar`, brand/footer blocks, and the `@media (max-width: 960px)` sidebar rules from `index.css` (scroll lock moved to `main` classes). Kept the `sidebar` class name on `<aside>` for scrollbar styling.

**PR22 (remove dead drawer class hooks):** Dropped unused `app--viewport-narrow` / `app--drawer-open` modifiers from `#app` after sidebar/drawer styles moved to Tailwind.

**PR23 (sidebar lock button Tailwind):** `shared/Button` `variant="sidebarLock"` now uses Tailwind utility classes instead of `.sidebar-lock-btn` in `index.css`.

**PR24 (ignore Vite dist):** Added root `dist/` to `.gitignore` so renderer build output stays out of version control.

**PR25 (screen-reader-only text):** Replaced custom `.visually-hidden` with Tailwind `sr-only` in `App.tsx` and removed the CSS rule.

 Later PRs should **build on** this foundation rather than reintroducing duplicate tooling.
