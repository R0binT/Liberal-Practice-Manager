# UI / UX principles (desktop renderer)

This document records how the Electron renderer UX is aligned with patterns from
widely cited, high-quality products (not pixel parity, but the same underlying ideas).

## References (patterns, not dependencies)

| Pattern | Examples | How we apply it |
|--------|----------|------------------|
| Clear app shell | Notion, Linear, Slack | Branded sidebar header, grouped nav, dedicated main surface |
| Focus & keyboard | GitHub, gov.uk Design System | Skip link to `#main-content` (only when the app is unlocked—hidden on session lock so it is not confused with security), `:focus-visible` on controls, landmark `main` |
| Trust & security UX | 1Password, banking apps | Dedicated auth panel with short copy explaining local encryption / lock |
| Motion accessibility | Apple HIG, WCAG | `prefers-reduced-motion` tones down sidebar slide and loading spinner |
| Density & readability | Modern health / practice SaaS | Base font 15px, 12px floor for secondary copy, consistent spacing tokens |

## Implementation map

- **Tokens:** `src/renderer/styles/design-system.css` (color, type, spacing, focus ring).
- **Layout & chrome:** `src/renderer/styles/index.css` (sidebar, skip link, `app-main`, auth shell).
- **Dark mode:** `src/renderer/styles/settings.css` (surface + gradient overrides).
- **Shell composition:** `src/renderer/App.tsx` (skip link, sidebar brand, lock control, `main` landmark, responsive drawer / desktop collapse).
- **Auth:** `src/renderer/components/AuthView.tsx` (centered card, i18n strings under `auth.*` and `app.*`).
- **Empty data:** `src/renderer/components/shared/EmptyState.tsx` + `.empty-state-panel` in `index.css`.

## Responsive sidebar

- **≤960px:** Sidebar is a **drawer** (off-canvas); toolbar **menu** button opens it; backdrop tap and **Escape** close it; choosing a nav item closes it.
- **Wide screens:** **‹** in the brand row hides the sidebar (persisted in `localStorage`); **›** in the **top main toolbar** (same band as the narrow hamburger) restores it.

## Security-related UX (user-visible)

- **Lock session** clears encryption keys from memory (`lockSecurity`). **Continue** reloads them using OS `safeStorage` plus, when enabled, an **app password** that wraps the master key (`docs/APP-PASSWORD.md`).
- **New installs** require an app password at setup (min length 10). **Legacy** databases can add a password from **Settings**.
- **Skip link** is omitted on the session lock screen so it is not read as “bypass the lock.”

## Future improvements (optional)

- Optional high-contrast theme flag.
- Deeper focus trap inside the open drawer for assistive tech.
