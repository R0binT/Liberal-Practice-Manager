# Liberal Practice Manager

<p align="center">
  <img src="assets/logo.png" alt="Liberal Practice Manager logo" width="140" />
</p>

Desktop application for managing a liberal practice: patients, appointments, invoices and quotes, with PDF generation, email sending, and GDPR compliance.

This repository is an **npm workspace** monorepo: the Electron app lives under `apps/desktop/src/`, shared types and SQLite schema live in [`packages/shared`](packages/shared/) (`@practice-manager/shared`), and an optional React Native (Expo) client lives in [`packages/mobile`](packages/mobile/). See [README-MONOREPO.md](README-MONOREPO.md) for mobile setup and shared-package usage.

## What's new

Recent updates focused on security hardening, performance improvements, and UX/accessibility:

- **Branding/UI**
  - Added the app logo (`assets/logo.png`) in the sidebar and lockscreen.
  - Updated brand layout (logo above product name/tagline) for clearer visual identity.
  - Centered the lockscreen section in the viewport.
- **Security**
  - Introduced trusted renderer validation for sensitive IPC calls via `handleFromTrustedRenderer`.
  - Tightened Content Security Policy in production (separate dev/prod CSP policies).
  - Removed duplicate CSP meta tag from `index.html` (CSP now managed in the main process).
  - Hardened PDF save flow by validating managed temporary PDF paths before cleanup.
  - Sanitized rich text recipient HTML to prevent unsafe rendering/injection.
  - Hardened commercial access controls to prevent free users from unlocking Pro-only flows through client-side bypasses.
  - Enforced safe entitlement defaults in production (no localStorage-based Pro preview overrides).
  - Added runtime feature guards for Pro actions (sync / Doctolib import), not only UI-level disabled states.
  - Enforced locked-view behavior in navigation (disabled + guarded click/keyboard handlers).
- **Performance**
  - Replaced synchronous file I/O with async `fs/promises` in key main-process handlers (`pdf`, `data`).
  - Reduced unnecessary refetch/recompute work in billing flows.
  - Introduced server-side pagination for heavy screens (`Patients`, `Appointments`, `Invoice history`, `Quotes history`).
  - Moved monthly revenue aggregation/filtering to database-backed paginated queries.
  - Limited patient selector option loading to keep interactive forms responsive.
- **UX & Accessibility**
  - Replaced unsafe HTML preview rendering with safe React-rendered content.
  - Improved keyboard accessibility for selectable appointment rows.
  - Added proper ARIA tab semantics and keyboard navigation in email/GDPR tab interfaces.
  - Completed a dashboard-style MUI shell migration with consistent feature page layouts and responsive drawer behavior.
  - Standardized control sizing and spacing across desktop/mobile views.
  - Fixed practitioner signature "reset to original" persistence across app restarts.

## What the app does

- **Patients** — Create, edit, delete; detailed patient record (contact details, social security number, notes). Search, list, and merge duplicate patients.
- **Appointments** — Create and edit appointments, duration and rate, payment status. List view and calendar view.
- **Billing** — Create invoices from selected sessions per patient; PDF generation; invoice history; re-issue. Payment selection workflow.
- **Monthly revenue** — View revenue by month.
- **Quotes** — Create quotes and quote history.
- **Email** — Send invoices and quotes by email via Gmail and Microsoft (OAuth2), plus iCloud/Yahoo/AOL (app-specific password). Compose modal with rich text, PDF attachments.
- **GDPR compliance** — Audit logging (all data access and modifications), patient data export (right to portability), patient data erasure (right to erasure), data retention policies, DPIA and ROPA storage.
- **Practitioner profile** — Configure profile (name, contact details, signature) on first launch.
- **Settings** — Language (French / English), light/dark theme, data export/import (JSON), Doctolib import (patients and appointments from CSV).
- **Commercial access** — Feature gating by tier, Pro badges in locked areas, and development-only entitlement preview controls.

Data is stored locally in a SQLite database (`facturation.db` in the app's user folder). PDFs are generated with LaTeX (TinyTeX) when available, falling back to PDFKit (Calibri fonts included).

## Tech stack

- **Electron** — Desktop app (main + preload + renderer processes).
- **React** — UI (components, lazy-loaded views, i18next for translations).
- **MUI (Material UI)** and **Tailwind CSS** — Component library and utility-first styling.
- **TypeScript** — Typing across the project.
- **Vite** — Build (main, preload, renderer) via Electron Forge (Vite plugin).
- **Native modules** — `better-sqlite3` and `keytar` are rebuilt for Electron on install. Packaged builds use Electron Forge’s **auto-unpack natives** plugin so `.node` binaries load correctly from the ASAR bundle.
- **SQLite** (better-sqlite3) — Local database (facturation.db).
- **PDFKit** — Invoice and quote PDF generation (fallback engine).
- **LaTeX / TinyTeX** — Primary PDF engine for professional-quality output. Automatically installed via `postinstall`. Falls back to PDFKit if unavailable.
- **Nodemailer** — Email sending with provider-specific SMTP + OAuth2/app-password authentication.
- **ExcelJS** — Used on the main process for data import.
- **date-fns** — Date manipulation and formatting.
- **ESLint & Prettier** — Linting and formatting (TypeScript, React, `react-hooks`, import ordering, Prettier integration).

## Prerequisites

- Node.js 18+ (CI uses Node 20)
- npm

## Installation and development

```bash
npm install
npm start
```

The `postinstall` script builds `@practice-manager/shared`, rebuilds `better-sqlite3` for Electron, and installs TinyTeX for LaTeX PDF generation.

## Environment variables

Copy `.env.example` to `.env` at the repository root:

```bash
cp .env.example .env
```

On Windows PowerShell: `Copy-Item .env.example .env`

Only **OAuth2** providers need keys in `.env`. **iCloud**, **Yahoo**, and **AOL** use passwords generated in the provider’s account settings and typed in the app (see the guides below).

### Provider setup guides

Step-by-step instructions to create credentials or app passwords for each provider:

| Provider | Documentation |
| -------- | ------------- |
| **Gmail (Google)** | [docs/email/google-gmail.md](docs/email/google-gmail.md) |
| **Microsoft (Outlook)** | [docs/email/microsoft-outlook.md](docs/email/microsoft-outlook.md) |
| **iCloud Mail** | [docs/email/icloud-mail.md](docs/email/icloud-mail.md) |
| **Yahoo Mail** | [docs/email/yahoo-mail.md](docs/email/yahoo-mail.md) |
| **AOL Mail** | [docs/email/aol-mail.md](docs/email/aol-mail.md) |

Index: [docs/email/README.md](docs/email/README.md).

### Environment keys (quick reference)

| Variable | Used for |
| -------- | -------- |
| `GOOGLE_CLIENT_ID` | Gmail OAuth2 — public client ID from Google Cloud (Desktop app) |
| `GOOGLE_CLIENT_SECRET` | Gmail OAuth2 — client secret paired with `GOOGLE_CLIENT_ID` |
| `MICROSOFT_CLIENT_ID` | Microsoft / Outlook OAuth2 — Entra **Application (client) ID** |
| `MICROSOFT_CLIENT_SECRET` | Microsoft / Outlook OAuth2 — Entra client secret |
| `PRACTICE_MANAGER_USER_DATA` | Optional. Absolute directory used as Electron **userData** (isolated profile). Used by `npm run screenshots` and can be set when running `npm run seed` / wipe scripts so they target that folder instead of the default roaming path. |
| `PRACTICE_MANAGER_SCREENSHOT_MODE` | Set to `1` only with a **throwaway** `PRACTICE_MANAGER_USER_DATA` directory. Initializes security without an app password so Playwright can capture UI; never use on a real practice profile. |

**Build note:** `vite.main.config.ts` inlines `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from `.env` at build time. Set `MICROSOFT_*` in `.env` (and in CI for releases); if Microsoft OAuth is empty in packaged builds, add those two variables to the same `define` block as the Google variables. For **packaged builds**, mirror secrets in your pipeline (for example GitHub Actions).

Details for each key and how to obtain it are in the provider documents linked above.

## Useful scripts

| Command                | Description                                                              |
| ---------------------- | ------------------------------------------------------------------------ |
| `npm start`            | Run the app in development mode                                          |
| `npm run dev`          | Run in development mode with database reset                              |
| `npm run seed`         | Populate the database with sample data                                   |
| `npm run wipe`         | Delete `facturation.db` in known user data folders (paths logged by the script; see `scripts/wipe.ts`) |
| `npm run reset-app-data -- --yes` | Factory reset: remove entire app user data dirs (+ keytar hint) |
| `npm run import-from-json` | Import data from a JSON file                                         |
| `npm run lint`         | ESLint check                                                             |
| `npm run lint:fix`     | Auto-fix ESLint issues                                                   |
| `npm run format`       | Prettier formatting for desktop app sources                              |
| `npm run format:check` | Check formatting for desktop app sources                                 |
| `npm run check`        | Lint + format:check                                                      |
| `npm run test`         | Run Jest unit tests locally                                              |
| `npm run test:ci`      | Jest in CI mode with coverage (used by `check:all`)                      |
| `npm run screenshots:install` | One-time: download Chromium for Playwright (used by `screenshots`) |
| `npm run screenshots`  | Regenerate **real UI** PNGs for `docs/CLIENT-USER-GUIDE.md` (needs a display) |
| `npm run check:all`    | Lint, format check, tests, and TypeScript `noEmit` (recommended before a PR) |
| `npm run rebuild`      | Rebuild native modules (`better-sqlite3`, `keytar`) for Electron       |
| `npm run build:shared` | Build `@practice-manager/shared` (also runs on `postinstall`)         |
| `npm run mobile`       | Start the Expo dev server for `packages/mobile`                         |
| `npm run mobile:android` | Build/run the Android app from `packages/mobile`                    |
| `npm run make:win:ci`  | Windows MSI/ZIP via WiX **without** bumping version (used in CI)       |
| `npm run install-tinytex` | Manually install TinyTeX for LaTeX PDF generation                     |
| `npm run verify-setup` | Verify the setup wizard configuration                                    |

## Build

Native addons (`better-sqlite3`, `keytar`) must match the Electron ABI. `npm install` runs `electron-rebuild`; packaged apps rely on Forge’s **auto-unpack natives** configuration in `forge.config.ts`.

- **Windows (WiX installer)**  
  WiX Toolset must be installed. Then:

  ```bash
  npm run make:win
  ```

  The MSI installer is produced in `out/make/wix/`. The script bumps the patch version, checks WiX, patches the template and runs the make.

- **Windows without WiX (Squirrel / portable)**

  ```bash
  npm run make:win:skip-wix
  ```

  Or `npm run package:win` for a package without an installer.

- **macOS**

  ```bash
  npm run make:mac
  ```

- **Package without installer**
  ```bash
  npm run package
  ```

- **Version-controlled builds**

  ```bash
  npm run make:patch   # bump patch version and build
  npm run make:minor   # bump minor version and build
  npm run make:major   # bump major version and build
  ```

## CI/CD and releases

A **GitHub Actions** workflow (`.github/workflows/build-windows.yml`) handles Windows builds:

- Triggered manually via `workflow_dispatch`.
- Runs on `windows-latest` with Node.js 20.
- Sets up WiX Toolset, builds MSI + ZIP installers.
- Uploads build artifacts and creates GitHub releases with the build files.

Release scripts for triggering builds from the command line:

| Command                   | Description                                 |
| ------------------------- | ------------------------------------------- |
| `npm run release`         | Bump patch version, tag, push, trigger CI   |
| `npm run release:patch`   | Same as `release` (patch bump)              |
| `npm run release:minor`   | Bump minor version, tag, push, trigger CI   |
| `npm run release:major`   | Bump major version, tag, push, trigger CI   |
| `npm run release:current` | Tag and release the current version         |

## Project structure

```
packages/
├── shared/                  # @practice-manager/shared — types, SQLite schema (tsup build)
└── mobile/                  # React Native / Expo app (optional; see README-MONOREPO.md)
landing/                     # Static marketing page (French); open index.html in a browser
apps/desktop/src/
├── main/                    # Electron main process
│   ├── main.ts              # Entry point, window creation, IPC registration
│   ├── config/              # Constants (IPC channels, etc.)
│   ├── fonts/               # Bundled fonts (Calibri regular + bold)
│   ├── ipc/
│   │   ├── index.ts         # Registration of all IPC handlers
│   │   ├── guards/          # IPC caller guards (trusted renderer checks)
│   │   └── handlers/        # patients, billing, invoices, quotes, pdf, practitioner, data, doctolib, shell, email, gdpr
│   ├── services/
│   │   ├── audit/           # GDPR audit logging
│   │   ├── data/            # SQLite (database.ts, schema.ts), load/save
│   │   ├── email/           # Email sending (nodemailer) + provider authentication (OAuth2/app-password)
│   │   ├── import/          # Doctolib import (CSV)
│   │   └── pdf/             # PDF generation (LaTeX primary, PDFKit fallback)
│   └── utils/               # logger, errors, window (window creation, context menu)
├── preload/
│   └── preload.ts           # Secure API exposure to the renderer
├── renderer/                # Renderer process (React)
│   ├── App.tsx              # Renderer root providers (router + theme + app contexts)
│   ├── components/          # Views and modals
│   │   ├── PatientsView, PatientDetailView, PatientFormView
│   │   ├── AppointmentsView, CalendarView
│   │   ├── BillingView, InvoiceHistoryView, MonthlyRevenueView
│   │   ├── QuotesView, QuotesHistoryView
│   │   ├── AuthView                        # Setup/unlock lockscreen
│   │   ├── GdprView                        # GDPR compliance tools
│   │   ├── PractitionerView, SettingsView, Navigation
│   │   ├── EmailComposeModal               # Email compose with rich text
│   │   ├── PatientMergeModal               # Merge duplicate patients
│   │   ├── CreateAppointmentModal, EditAppointmentModal
│   │   ├── InvoiceDetailModal, PaymentSelectionModal
│   │   └── shared/          # Reusable UI: Badge, Modal, ConfirmDialog, FormSelect, FormTextarea, FormGroup, DatePicker, DateTimePicker, SearchableSelect, RichTextEditor, ConsentCheckbox (MUI `TextField` / `Button` used directly in views)
│   ├── contexts/            # AppShellContext, NotificationContext
│   ├── layout/              # Authenticated layout and dashboard shell wrappers
│   ├── hooks/               # useNotification
│   ├── i18n/                # config + locales (fr, en)
│   ├── routes/              # app-router, feature route definitions, route metadata
│   ├── utils/               # Utility functions
│   └── styles/              # Global CSS and design system
└── shared/
    └── types/               # Re-exports `@practice-manager/shared` (single import surface for the desktop app)
```

At the **repository root**, `docs/email/` holds per-provider email configuration guides (Google, Microsoft, iCloud, Yahoo, AOL). `scripts/` holds `seed.ts`, `wipe.ts`, JSON import/reset, TinyTeX install, WiX/release automation, and optional `layout-div-to-box.mjs` for layout migrations (see `package.json` `scripts` for entry points).

- **Main**: Electron window, IPC, SQLite (better-sqlite3), PDF generation (LaTeX/PDFKit), email (multi-provider), GDPR audit, Doctolib import.
- **Preload**: bridge between main and renderer via `window.electronAPI`.
- **Renderer**: React + `createHashRouter` route tree, shared dashboard shell, lazy-loaded feature routes, and `electronAPI` calls for all operations.

## Dependencies and `npm audit`

After `npm install`, you may see **warnings** (deprecated dependencies) and **vulnerabilities** (security issues). Here's the situation:

- **Deprecated warnings**: many come from transitive dependencies (Electron Forge, ESLint, etc.). They do not affect app execution. They can be reduced by updating tooling (e.g. ESLint 9, Vite 6+) later.
- **Vulnerabilities**: `npm audit fix` fixes what it can without major changes. The rest mainly concerns **development tools** (ESLint, Vite, Electron Forge / `tar`, `tmp`): they are not shipped to end users. The `overrides` field in `package.json` pins a newer `tar` version to limit risk during install.
- To check: `npm audit` (status) and `npm audit fix` (automatic fixes without breaking changes).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, code style, and how to submit pull requests.

## Security

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities.

## License

MIT — see [LICENSE](LICENSE).

## Author

Robin Thiry
