# Hexagonal Architecture – Current State & Target

This document describes the **current** project structure, the **target** hexagonal (ports & adapters) layout, and a **phased migration** plan for the Liberal Practice Manager Electron app.

---

## 1. Current Structure (Analysis)

### 1.1 Folder layout

```
src/
├── main/                    # Electron main process
│   ├── config/              # IPC channel names, constants
│   ├── ipc/
│   │   ├── index.ts         # Registers all IPC handlers
│   │   └── handlers/        # One file per domain (patients, billing, invoices, quotes, pdf, email, gdpr, doctolib, practitioner, data, shell)
│   ├── services/            # Concrete implementations (I/O, frameworks)
│   │   ├── data/            # SQLite via better-sqlite3, schema, migrations
│   │   ├── email/           # Gmail API, OAuth2, nodemailer
│   │   ├── pdf/             # PDFKit, LaTeX
│   │   ├── import/          # Doctolib CSV import
│   │   └── audit/           # Audit log (writes to DB)
│   └── utils/               # Logger, window helpers, errors
├── preload/                 # Exposes safe API to renderer
├── renderer/               # React UI (components, hooks, contexts, i18n, styles)
└── shared/                  # Re-exports from @practice-manager/shared

packages/
└── shared/                  # Domain types, schema SQL, constants (no Electron/Node UI deps)
```

### 1.2 Current dependency flow

- **IPC handlers** import **services** and **shared types** directly.
- **Services** import **shared types**, **Electron** (`app`, `BrowserWindow`), **Node** (`fs`, `path`), and each other in a few places (e.g. audit used by many handlers).
- **Domain** is mostly **types** in `packages/shared`; business rules are scattered inside `DatabaseManager` and inside handlers (e.g. GDPR anonymization, invoice numbering).

So today:

- **Driving (primary) adapters:** IPC handlers.
- **Driven (secondary) adapters:** `services/data`, `services/email`, `services/pdf`, `services/import`, `services/audit`.
- **Application logic:** Mixed into handlers and into `DatabaseManager` (orchestration + persistence in one place).
- **Ports:** None; everything depends on concrete implementations.

---

## 2. Target: Hexagonal Architecture

### 2.1 Principles

- **Domain** at the centre: entities, value objects, domain rules. No dependency on Electron, Node, or UI.
- **Ports:** Interfaces that define how the application uses the “outside” (persistence, PDF, email, audit, file system). Defined by the application/domain, implemented by adapters.
- **Application (use cases):** Application services that orchestrate domain and call ports. No dependency on concrete DB or PDF libraries.
- **Adapters (driven):** Implement ports (e.g. SQLite for persistence, PDFKit for PDF, Gmail for email).
- **Adapters (driving):** Entry points that call application services (e.g. IPC handlers). They translate “IPC request” → “application call” → “IPC response”.

Dependency rule: **Domain ← Application ← Ports ← Adapters**. Nothing in domain or application imports from `main/services` or `electron` directly; they depend only on port interfaces.

### 2.2 Proposed folder structure (main process)

```
src/main/
├── domain/                    # Optional: pure domain logic (if we extract from shared)
│   └── (only if we add domain services beyond types)
├── application/               # Use cases & ports
│   ├── ports/                 # Interfaces (secondary / driven)
│   │   ├── patient-repository.ts
│   │   ├── billing-repository.ts
│   │   ├── invoice-repository.ts
│   │   ├── quote-repository.ts
│   │   ├── practitioner-repository.ts
│   │   ├── audit-logger.ts
│   │   ├── pdf-generator.ts
│   │   ├── email-sender.ts
│   │   ├── file-system.ts     # Optional: save dialog, read/write file
│   │   └── index.ts
│   ├── services/             # Application services (use cases)
│   │   ├── patient-service.ts
│   │   ├── billing-service.ts
│   │   ├── invoice-service.ts
│   │   ├── quote-service.ts
│   │   ├── practitioner-service.ts
│   │   ├── pdf-service.ts
│   │   ├── email-service.ts
│   │   ├── gdpr-service.ts
│   │   ├── import-service.ts
│   │   └── index.ts
│   └── index.ts
├── adapters/
│   ├── driving/              # Entry points (call application)
│   │   └── ipc/
│   │       ├── index.ts
│   │       └── handlers/     # Thin: IPC → application service → response
│   └── driven/               # Implement ports
│       ├── persistence/      # Current services/data → implements repository ports
│       │   ├── sqlite-*.ts   # One or more files implementing *Repository
│       │   └── index.ts
│       ├── pdf/              # Current services/pdf → implements PdfGenerator
│       ├── email/            # Current services/email → implements EmailSender (+ OAuth)
│       ├── import/           # Doctolib CSV → can depend on repositories via ports
│       └── audit/            # Implements AuditLogger
├── config/
├── utils/                    # Logger, errors, window (infrastructure)
└── main.ts
```

- **`packages/shared`** stays the **single source of truth** for domain types and schema; `src/main/domain` is only needed if we add pure domain services (e.g. invoice number generation, validation) that don’t belong in application services.
- **Renderer** and **preload** stay as they are; only the main process is reorganized. Preload still exposes the same API; only the implementation behind IPC moves to application + adapters.

### 2.3 Ports (interfaces) – summary

| Port | Responsibility | Current implementor |
|------|----------------|---------------------|
| `PatientRepository` | CRUD patients, anonymize in invoices/quotes | `dbManager` (DatabaseManager) |
| `BillingRepository` | CRUD billing sessions | `dbManager` |
| `InvoiceRepository` | CRUD invoices, next number, list by patient | `dbManager` |
| `QuoteRepository` | CRUD quotes, next number | `dbManager` |
| `PractitionerRepository` | Get/update practitioner | `dbManager` |
| `AuditLogger` | Log audit events (entity, action, id, optional note) | `auditService` |
| `PdfGenerator` | Generate PDF from billing info, return path or buffer | `services/pdf` (PDFKit + LaTeX) |
| `EmailSender` | Send email, fetch signature, OAuth config | `emailService`, gmail-api, oauth2 |
| `FileSystem` (optional) | Save dialog, read/write file (for PDF save, export) | Electron + fs in handlers |

You can start with a single **`DataRepository`** (or **`Persistence`**) that groups all DB operations if you prefer fewer ports; then split into per-aggregate repositories when it becomes clearer.

### 2.4 Application services (use cases)

- **PatientService:** create, update, get, getAll, delete (with anonymization orchestration).
- **BillingService:** create, update, get, getByPatient, getAll, delete.
- **InvoiceService:** create, update, get, list, mark paid/unpaid, next number; may call PdfGenerator and AuditLogger.
- **QuoteService:** create, update, get, list, delete, next number; may call PdfGenerator and AuditLogger.
- **PractitionerService:** get, update.
- **PdfService:** generate invoice/quote PDF (delegates to PdfGenerator port, optional FileSystem for save).
- **EmailService:** send, get signature, OAuth status (delegates to EmailSender port).
- **GdprService:** retention, DPIA, ROPA, audit export (uses repositories + AuditLogger).
- **ImportService:** import patients/appointments from Doctolib CSV (uses repositories + AuditLogger).

Handlers then do: `ipcMain.handle(CHANNEL, async (_e, ...args) => patientService.create(...args)` (with error mapping and logging if desired).

### 2.5 Dependency injection

- **Composition root** (e.g. in `main.ts` or a dedicated `composition.ts`): build concrete adapters (SQLite, PDFKit, Gmail, audit), then build application services by passing in these adapters (as port interfaces).
- Pass the same service instances into the IPC registration so that all handlers use the same use-case layer.

---

## 3. Migration Strategy (Phased)

### Phase 1 – Introduce ports and adapters without moving files

1. Add **`src/main/application/ports/`** and define one port at a time (e.g. `PatientRepository` with the methods that `patients` handler and GDPR need).
2. Implement that port in the existing **`services/data`** (e.g. a thin wrapper or the same `DatabaseManager` but cast to the port interface where it’s used).
3. Add **`src/main/application/services/patient-service.ts`** that takes `PatientRepository` and `AuditLogger` and implements the use cases currently in the patients handler.
4. In the **patients** IPC handler, depend on `PatientService` instead of `dbManager` + `auditService` directly. Wire `PatientService` in main (or a small composition module) with the existing `dbManager` and `auditService` as implementations of the ports.

Result: one slice (patients) is hexagonal; the rest of the app still uses the old structure.

### Phase 2 – Extract more use cases and repositories

1. Repeat for **billing**, **invoices**, **quotes**, **practitioner**: define ports, application service, thin handler.
2. Split **DatabaseManager** into several repository classes (or facades) that each implement one port, so that services don’t depend on a single giant DB object.

### Phase 3 – PDF, email, audit

1. Define **PdfGenerator** and **EmailSender** (and optionally **FileSystem**) ports; implement them with current `services/pdf` and `services/email`.
2. **PdfService** and **EmailService** in the application layer call these ports; IPC handlers call the application services.
3. **AuditLogger** port and **audit** adapter: already used from handlers and from other services; ensure only the application layer (or adapters) calls it, not the renderer.

### Phase 4 – Cleanup and optional domain layer

1. Move any remaining business logic out of `DatabaseManager` and handlers into application services or, if pure, into `domain/`.
2. Move **handlers** under **`adapters/driving/ipc`** and **concrete implementations** under **`adapters/driven/`** (persistence, pdf, email, import, audit) for a clear hexagonal layout.
3. Keep **config**, **utils**, **main.ts** as infrastructure; main.ts composes and starts the app.

---

## 4. What stays unchanged

- **packages/shared:** Domain types, schema, constants. No structural change; only consumed by main and renderer as today.
- **Renderer:** No change; it still uses the same preload API and IPC channel names.
- **Preload:** No change; still exposes the same method names and channels.
- **Build and Electron entry:** `main.ts` remains the entry; only its imports and composition (registering handlers with application services) change.

---

## 5. Benefits after migration

- **Testability:** Application services and domain can be unit-tested with in-memory or mock implementations of the ports.
- **Swappability:** Replace SQLite with another persistence implementation, or PDFKit with another generator, by adding new adapters that implement the same ports.
- **Clarity:** Use cases live in one place (application services); handlers stay thin (IPC translation only).
- **Dependency rule:** Clear direction: domain ← application ← ports ← adapters; no framework or I/O in the core.

If you want to proceed, a practical order is: **Phase 1 (patients only)** as a proof of concept, then extend to the rest of the domains and move folders in Phase 4.
