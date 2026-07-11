# Mobile app — hexagonal layout

This Expo app should mirror the desktop split:

| Layer | Location (target) | Responsibility |
|--------|-------------------|----------------|
| **Application core** | `@practice-manager/application` | Use cases + ports (no React Native / Expo imports). |
| **Contracts** | `@practice-manager/shared` | DTOs and wire types shared with desktop. |
| **Driving adapters** | `app/` routes & components | UI, navigation, user actions. |
| **UI → core boundary** | `src/application-client/` | Thin gateways (same idea as desktop `application-client/`); no raw DB here. |
| **Driven adapters** | `src/adapters/` (add as features grow) | e.g. `expo-sqlite` implementing a narrowed persistence port, secure storage, push, etc. |
| **Composition** | `src/composition/root.ts` | Opens SQLite + exposes `getPatientUseCases()` (wired to `MobileSqlitePersistence`). |

**Current wiring:** `MobileSqlitePersistence` implements the full `PersistencePort`: **patients**, **`meta`**, and **invoices / quotes** (reads + GDPR + `exportData` snapshot fields; invoice/quote **creates** still `notImplemented`). **`InvoiceUseCases` / `QuoteUseCases`** are composed in `root.ts`; **`invoices-gateway`** / **`quotes-gateway`** back read-only **Factures** / **Devis** lists and **detail** routes (`[id]`). Patient flows use **`PatientUseCases`** as before. UI talks to `@practice-manager/application` only through `src/application-client/` gateways and `expo-router` + **`@react-navigation/native`**. `babel-plugin-module-resolver` + `tsconfig` `paths` map `@/*` → `src/*`.

**Desktop → mobile data:** use a **JSON full export** from the desktop app (decrypted snapshot). See `docs/desktop-snapshot-import.md` and **Sauvegarde** at route `/backup-restore` (`app/(main)/backup-restore`). Raw `facturation.db` is not supported on mobile.

**Routing:** feature screens live only under `app/(main)/` (ADR 0018). `app/index.tsx` is the lockscreen; after unlock, navigation goes to `/patients`.

**Next:** flesh out billing / practitioner / sync tables or introduce a narrower port if the full interface becomes heavy.

Dependencies: `package.json` includes `@practice-manager/shared`, `@practice-manager/application`, and `@react-navigation/native` so new screens can depend on the shared core without copying types.
