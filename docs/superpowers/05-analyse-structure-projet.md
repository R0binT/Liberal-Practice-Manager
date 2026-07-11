# Analyse de la structure du projet

**Date :** 2026-07-11 · **Version :** 1  
**Objectif :** Challenger l'organisation des fichiers, dossiers et frontières entre packages.

---

## 1. Structure actuelle (vue d'ensemble)

```
Liberal-practice-manager/
├── apps/desktop/src/
│   ├── main/
│   │   ├── framework/          # bootstrap Electron (main.ts)
│   │   ├── composition/        # 15 × *-instance.ts (wiring use-cases)
│   │   ├── adapters/           # persistence, email, pdf, security, sync, import…
│   │   ├── ipc/controllers/    # 15 controllers plats (*.ts)
│   │   ├── config/
│   │   ├── utils/
│   │   └── persistence.ts      # export canonical PersistencePort
│   ├── preload/
│   ├── renderer/
│   │   ├── application-client/ # 14 × *-client.ts (gateways IPC)
│   │   ├── components/         # *View.tsx + modals + menus (mélangés)
│   │   ├── components/layout/  # FeaturePageLayout, FeatureListPageCard
│   │   ├── layout/             # authenticated-layout, dashboard-shell
│   │   ├── routes/
│   │   ├── contexts/, hooks/, lib/, styles/, i18n/, utils/
│   ├── shared/types/           # ⚠ shim re-export + extension ViewName
│   └── typings/
├── packages/
│   ├── application/            # use-cases, ports, types
│   ├── shared/                 # contrats + schema (+ dist/ versionné)
│   ├── mobile/
│   │   ├── app/                # Expo Router (routes + écrans inline)
│   │   └── src/                # adapters, gateways, hooks, i18n
│   └── license-server/
├── scripts/                    # 31 fichiers hétérogènes (.ts, .cjs, .ps1…)
├── docs/adr, docs/superpowers, docs/email…
├── landing/index.html          # orphan
└── [racine] forge.config.ts, vite.*.config.ts, index.html, tailwind.config.ts
```

---

## 2. Ce qui fonctionne bien

| Pattern | Pourquoi c'est sain |
|---|---|
| `packages/application` isolé | Aucun import Electron/React — hexagone respecté |
| `main/composition/` | Wiring explicite use-case ← port |
| `renderer/application-client/` | Renderer ne touche pas IPC directement |
| `main/ipc/controllers/` par domaine | 1 fichier ≈ 1 bounded context IPC |
| `preload` minimal | Bonne pratique Electron |
| `packages/shared/schema.ts` | DDL unique desktop (pas encore mobile) |
| `docs/adr/` + `docs/superpowers/` | Gouvernance documentaire récente |

**Verdict :** l'**architecture logique** (hexagonal + IPC) est saine. Les problèmes sont surtout **organisationnels** et **cohérence des chemins d'import**.

---

## 3. Problèmes structurels (détail)

### S-001 🔴 Shim `apps/desktop/src/shared` — double chemin de types

**Constat :**

- `apps/desktop/src/shared/types/index.ts` = `export * from '@practice-manager/shared'`
- Fichiers individuels (`pdf.ts`, `patient.ts`…) = re-exports purs
- **Seule extension réelle :** `ViewName.SECURITY`, `ViewName.BACKUP_RESTORE` dans `common.ts`
- Le **renderer n'importe jamais** `@practice-manager/shared` directement (0 occurrence)
- **~45 fichiers** utilisent `../../shared/types` ou variantes

**Problème :** CONTRIBUTING dit « phased toward packages/shared » mais le shim **masque** la migration — les devs continuent d'importer le mauvais chemin.

**Cible :** supprimer le shim ; `ViewName` desktop → `renderer/routing/view-name.ts` ou étendre `@practice-manager/shared`.

---

### S-002 🔴 Mobile — double arbre de routes Expo

**Constat :** routes **dupliquées** avec implémentations divergentes :

| Legacy (à retirer) | Canonique `(main)/` | Diff observée |
|---|---|---|
| `app/billing/index.tsx` | `app/(main)/billing/index.tsx` | Legacy sans i18n, `getAppTheme()` direct |
| `app/patients/` | `app/(main)/patients/` | idem |
| `app/quotes/` | `app/(main)/quotes/` | idem |
| `app/invoices/` | `app/(main)/invoice-history/` | nom différent |
| `app/revenue/` | `app/(main)/monthly-revenue/` | idem |

**Risque :** deep links / dev ouvre la mauvaise route ; corrections appliquées seulement sur une branche.

---

### S-003 🔴 Persistance monolithique mal decoupée

**Constat :**

- `database.ts` (3470 LOC) = schema init + migrations + mapping + **toutes** les requêtes
- `persistence.ts` à la racine `main/` vs implémentation dans `adapters/persistence/`

**Cible :** `adapters/persistence/repositories/{patients,billing,invoices,…}.ts` + `database.ts` = lifecycle/connection seulement.

---

### S-004 🟠 Renderer — pas de séparation views / components

**Constat :** CONTRIBUTING mentionne « views » ; dossier **inexistant**.

| Type | Exemples | Emplacement actuel |
|---|---|---|
| Pages | `BillingView`, `SettingsView`, `PatientsView` | `components/` |
| Modales | `CreateAppointmentModal`, `InvoiceDetailModal` | `components/` |
| Menus | `ContextMenu`, `AppointmentContextMenu` | `components/` |

**Impact :** difficile de savoir ce qui est une **route** vs un **widget** ; `components/` devient un fourre-tout.

---

### S-005 🟠 Deux dossiers `layout/`

| Chemin | Contenu |
|---|---|
| `renderer/layout/` | Shell app (drawer, auth layout) |
| `renderer/components/layout/` | Cartes liste feature |

**Impact :** confusion « où mettre un nouveau layout ? »

**Cible :** `renderer/shell/` + `renderer/components/feature-layout/` (ou colocation feature).

---

### S-006 🟠 Config Electron à la racine du monorepo

**Constat :** `forge.config.ts`, `vite.main.config.ts`, `vite.preload.config.ts`, `vite.renderer.config.ts`, `index.html`, `tailwind.config.ts` à la **racine**, pas dans `apps/desktop/`.

**Impact :**

- `apps/*` workspace suggère app autonome — desktop ne l'est pas
- `package.json` racine = méta desktop + workspaces (rôle mixte)
- onboarding : « où est l'app desktop ? » → deux endroits

**Challenge :** déplacer est **coûteux** (Forge paths) — acceptable en **Phase structure tardive** ou documenter comme exception explicite.

---

### S-007 🟠 Scripts coupent les frontières de packages

**Constat :** scripts importent directement les internals desktop :

| Script | Import problématique |
|---|---|
| `seed.ts`, `import-from-json.ts` | `apps/desktop/src/shared/types`, `adapters/persistence/schema` |
| `wipe.ts`, `reset-app-data.ts`, `cleanup-doctolib-import.ts` | `user-data-locations`, `schema` |

**Problème :** scripts couplés à la structure interne desktop — refactor persistence casse les scripts.

**Cible :** `scripts/lib/` ou package `@practice-manager/dev-tools` avec API stable (db path, openDb, seed helpers).

---

### S-008 🟠 Composition root — 15 fichiers singleton

```
composition/
  patient-use-cases-instance.ts
  billing-use-cases-instance.ts
  … (13 autres)
```

**Pattern actuel :** 1 export par fichier — lisible mais verbeux.

**Alternative (optionnelle) :** `composition/index.ts` factory + sous-modules par domaine — **pas urgent** si chaque fichier reste < 50 LOC.

---

### S-009 🟡 Incohérence nommage cross-platform

| Desktop | Mobile |
|---|---|
| `application-client/*-client.ts` | `application-client/*-gateway.ts` |

Même rôle, noms différents — friction mental pour contributeurs full-stack.

**Recommandation :** aligner sur `*-gateway` ou `*-client` **partout** (ADR léger).

---

### S-010 🟡 Mobile — code split `app/` vs `src/`

| `app/` | `src/` |
|---|---|
| Routes + écrans (souvent gros fichiers inline) | Adapters, gateways, hooks |
| `theme.ts`, `theme-styles.ts` | `hooks/use-app-theme.ts` |
| Peu de composants réutilisables | `components/` (2 fichiers) |

**Problème :** logique UI volumineuse **dans** `app/**/index.tsx` au lieu de `src/screens/` ou `src/features/`.

---

### S-011 🟡 i18n mobile fragmenté

4 sources : `locales/fr.json`, `mobile-extra-fr.json`, `mobile-screens-fr.json`, + EN equivalents.

Desktop : 2 fichiers (`fr.json`, `en.json`). Asymétrie de maintenance.

---

### S-012 🟡 Artefacts et dossiers orphans

- `packages/shared/dist/` suivi git (build output)
- `landing/index.html` — non référencé CONTRIBUTING/README
- `format` npm script : **`apps/desktop/src` seulement** — packages/mobile/application non formatés par défaut

---

### S-013 🟡 Vues wrapper inutiles

`SecurityView.tsx`, `BackupRestoreView.tsx` (~9 LOC) → délèguent à `SettingsView mode=…`.

**Options :** query param `/settings?tab=security` ou onglets MUI — supprime 2 routes + 2 fichiers.

---

## 4. Frontières d'import — matrice

| De → Vers | Autorisé | État réel |
|---|---|---|
| renderer → application-client | ✅ | ✅ |
| renderer → @practice-manager/shared | ✅ | ❌ passe par shim |
| renderer → main/adapters | ❌ | ✅ respecté |
| main → application | ✅ | ✅ |
| scripts → main/adapters | ⚠ éviter | ❌ couplé |
| mobile app → @/ src | ✅ | ✅ |
| application → electron | ❌ | ✅ |

---

## 5. Structure cible (progressive)

```
packages/shared/                 # seul contrat cross-app
packages/application/
apps/desktop/src/
  main/
    adapters/persistence/
      database.ts                # connexion + migrations only
      repositories/*.ts            # requêtes par agrégat
    composition/                   # wiring (regroupé optionnel)
  renderer/
    views/                         # *View.tsx (pages routées)
    components/                    # modals, menus, inputs
    shell/                         # dashboard-shell, auth layout
    features/                      # optionnel: billing/, patients/ colocation
    application-client/
packages/mobile/
  app/(main)/                      # routes minces → redirect to screens
  src/
    screens/                       # UI extraite des routes
    adapters/, application-client/
scripts/lib/                       # API stable DB/dev
```

**Principe :** migrations **mécaniques** (déplacer + fix imports) avant refactors logiques.

---

## 6. Anti-patterns à ne pas introduire

| Anti-pattern | Pourquoi |
|---|---|
| `features/` desktop avec logique métier | Rester dans `@practice-manager/application` |
| Nouveau dossier `apps/desktop/src/shared/v2` | Supprimer shim, pas le dupliquer |
| Colocation sans tests | Chaque extraction `views/` = update imports + smoke route |
| Big-bang move vite configs | Incremental + CI package win |

---

## 7. Liens

- Problèmes IDs : `P-STRUCT-*` dans [02-problemes-identifies.md](./02-problemes-identifies.md)
- Plan : **Phase 3 — Structure** dans [03-plan-d-action.md](./03-plan-d-action.md)
- ADR monorepo : [0001](../adr/0001-monorepo-npm-workspaces.md)
