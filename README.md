# Liberal Practice Manager

Desktop application for managing a liberal practice: patients, appointments, invoices and quotes, with PDF generation.

## What the app does

- **Patients** — Create, edit, delete; detailed patient record (contact details, social security number, notes). Search and list.
- **Appointments** — Create and edit appointments, duration and rate, payment status. List view of appointments.
- **Billing** — Create invoices from selected sessions per patient; PDF generation; invoice history; re-issue.
- **Monthly revenue** — View revenue by month.
- **Quotes** — Create quotes and quote history.
- **Practitioner profile** — Configure profile (name, contact details, signature) on first launch.
- **Settings** — Language (French / English), light/dark theme, data export/import (JSON), Doctolib import (patients and appointments from CSV).

Data is stored locally in a SQLite database (`facturation.db` in the app’s user folder). PDFs are generated with PDFKit (Calibri fonts included).

## Tech stack

- **Electron** — Desktop app (main + preload + renderer processes).
- **React** — UI (components, lazy-loaded views, i18next for translations).
- **TypeScript** — Typing across the project.
- **Vite** — Build (main, preload, renderer) via Electron Forge (Vite plugin).
- **SQLite** (better-sqlite3) — Local database (facturation.db).
- **PDFKit** — Invoice and quote PDF generation.
- **ExcelJS** — Used on the main process for data import.
- **ESLint & Prettier** — Linting and formatting.

## Prerequisites

- Node.js 18+
- npm

## Installation and development

```bash
npm install
npm start
```

## Useful scripts

| Command               | Description                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| `npm start`           | Run the app in development mode                                          |
| `npm run seed`        | Populate the database with sample data                                   |
| `npm run wipe`        | Clear all data (patients, sessions, invoices, quotes, practitioner)      |
| `npm run lint`        | ESLint check                                                             |
| `npm run lint:fix`    | Auto-fix ESLint issues                                                   |
| `npm run format`      | Prettier formatting                                                      |
| `npm run format:check`| Check formatting                                                         |
| `npm run check`       | Lint + format:check                                                      |

## Dependencies and `npm audit`

After `npm install`, you may see **warnings** (deprecated dependencies) and **vulnerabilities** (security issues). Here’s the situation:

- **Deprecated warnings**: many come from transitive dependencies (Electron Forge, ESLint, etc.). They do not affect app execution. They can be reduced by updating tooling (e.g. ESLint 9, Vite 6+) later.
- **Vulnerabilities**: `npm audit fix` fixes what it can without major changes. The rest mainly concerns **development tools** (ESLint, Vite, Electron Forge / `tar`, `tmp`): they are not shipped to end users. The `overrides` field in `package.json` pins a newer `tar` version to limit risk during install.
- To check: `npm audit` (status) and `npm audit fix` (automatic fixes without breaking changes).

## Build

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

## Project structure

```
src/
├── main/                    # Electron main process
│   ├── main.ts              # Entry point, window creation, IPC registration
│   ├── config/              # Constants (IPC channels, etc.)
│   ├── ipc/
│   │   ├── index.ts         # Registration of all IPC handlers
│   │   └── handlers/        # patients, billing, invoices, quotes, pdf, practitioner, data, doctolib, shell
│   ├── services/
│   │   ├── data/            # SQLite (database.ts, schema.ts), load/save
│   │   ├── pdf/             # PDF generation (PDFKit, optional LaTeX)
│   │   └── import/          # Doctolib import (CSV)
│   ├── scripts/             # seed.ts, wipe.ts
│   └── utils/               # logger, errors, window (window creation, context menu)
├── preload/
│   └── preload.ts           # Secure API exposure to the renderer
├── renderer/                # Renderer process (React)
│   ├── App.tsx              # View router, global state (patients, current view)
│   ├── components/          # Views (Patients, PatientDetail, Appointments, Billing, InvoiceHistory, MonthlyRevenue, Quotes, QuotesHistory, Practitioner, Settings) + modals and shared components
│   ├── contexts/            # NotificationContext
│   ├── hooks/               # useNotification
│   ├── i18n/                # config + locales (fr, en)
│   └── styles/              # Global CSS and design system
└── shared/
    └── types/               # Shared types (patient, billing, invoice, quote, practitioner, common)
```

- **Main**: Electron window, IPC, SQLite (better-sqlite3), PDF generation, Doctolib import.
- **Preload**: bridge between main and renderer via `window.electronAPI`.
- **Renderer**: React, view-based navigation, calls to `electronAPI` for all operations.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, code style, and how to submit pull requests.

## Security

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities.

## License

MIT — see [LICENSE](LICENSE).

## Author

Robin Thiry
