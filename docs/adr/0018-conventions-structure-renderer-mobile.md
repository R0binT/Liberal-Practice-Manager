# ADR 0018 — Conventions de structure renderer (desktop) et mobile

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `structure`, `organisation`, `desktop`, `mobile`, `conventions`

## Contexte

Le monorepo a évolué rapidement (migration MUI desktop, ajout mobile Expo). L'analyse structure ([`docs/superpowers/05-analyse-structure-projet.md`](../superpowers/05-analyse-structure-projet.md)) a identifié :

- un shim `apps/desktop/src/shared` masquant `@practice-manager/shared` ;
- des **routes Expo dupliquées** (`app/billing/` vs `app/(main)/billing/`) ;
- des pages `*View.tsx` mélangées aux modales dans `components/` ;
- deux dossiers `layout/` côté renderer ;
- nommage incohérent `*-client` (desktop) vs `*-gateway` (mobile).

Sans conventions explicites, chaque PR reproduit les mêmes anti-patterns.

## Décision

### 1. Desktop renderer — cible

| Dossier | Contenu | Interdit |
|---|---|---|
| `renderer/views/` | Composants **routés** (`*View.tsx`) | Logique métier directe, accès DB |
| `renderer/components/` | Modales, menus, inputs, widgets réutilisables | Pages entières routées |
| `renderer/shell/` | Layout app (`dashboard-shell`, `authenticated-layout`) | Composants feature-specific |
| `renderer/components/feature-layout/` | `FeaturePageLayout`, `FeatureListPageCard` | Shell global |
| `renderer/application-client/` | Gateways IPC (`*-client.ts`) | Appels `window.electronAPI` hors gateways |
| `renderer/routing/` | `view-name.ts` (extensions desktop de routing) | Types domaine génériques |

**Imports types :** `@practice-manager/shared` directement — **pas** `apps/desktop/src/shared`.

**Nommage fichiers :**

- Pages : `PascalCase` + suffixe `View` (`PatientsView.tsx`)
- Shell / layout : `kebab-case.tsx`
- Routes : `kebab-case.tsx`

### 2. Mobile Expo — cible

| Dossier | Contenu |
|---|---|
| `app/(main)/` | **Seul** arbre de routes feature (drawer) |
| `app/index.tsx` | Lockscreen / redirect vers `(main)` |
| `app/_layout.tsx` | Providers globaux + Stack (`index`, `(main)`) |
| `src/screens/` | UI extraite des routes (migration progressive) |
| `src/application-client/` | Gateways (`*-gateway.ts`) |
| `src/adapters/` | Driven adapters (persistence, etc.) |
| `src/composition/` | Composition root |

**Interdit :** routes feature dupliquées hors `(main)/` (ex. `app/billing/` supprimé).

**Routes canoniques :**

| Feature | Path |
|---|---|
| Patients | `/patients` |
| Billing | `/billing` |
| Invoice history | `/invoice-history` |
| Quotes | `/quotes` |
| Monthly revenue | `/monthly-revenue` |
| Backup | `/backup-restore` |

### 3. Nommage cross-platform (gateways)

Nous standardisons sur **`gateway`** pour les deux clients :

- Desktop : renommer `*-client.ts` → `*-gateway.ts` **progressivement** (pas de big-bang)
- Nouveaux fichiers : toujours `*-gateway.ts`

### 4. Main process desktop (inchangé, rappel)

| Dossier | Rôle |
|---|---|
| `main/adapters/` | Implémentations ports |
| `main/adapters/persistence/repositories/` | Requêtes SQL par agrégat (cible decoupage `database.ts`) |
| `main/composition/` | Instances use-cases |
| `main/ipc/controllers/` | 1 controller par domaine IPC |

### 5. Scripts

Les scripts npm (`scripts/`) **n'importent pas** `apps/desktop/src/main/adapters/**` directement.

Cible : `scripts/lib/db-open.ts` + `@practice-manager/shared`.

### 6. Plan de migration (obligatoire incremental)

| Phase | Action | ADR / doc |
|---|---|---|
| **3.0** | Supprimer routes mobile legacy ; root layout + providers | Cet ADR |
| **3.1** | Supprimer shim `apps/desktop/src/shared` | ADR 0005 amend |
| **3.2** | Créer `renderer/views/`, `renderer/shell/` | Cet ADR |
| **3.3** | `persistence/repositories/` | ADR 0004 |

Pas de big-bang ; chaque phase = 1 PR testable + gate CI.

## Conséquences

### Positives

- Un seul chemin par feature mobile
- Onboarding clair (« où mettre un écran ? »)
- Alignement CONTRIBUTING / code
- Réduction merge conflicts sur doublons

### Négatives / dette

- PRs en cours touchant legacy mobile devront rebaser
- Renommage `*-client` desktop = churn imports (différé)
- Déplacement Forge/Vite sous `apps/desktop/` **hors scope** de cet ADR

### Règles dérivées (obligatoires)

- Nouvelle route mobile → **uniquement** sous `app/(main)/`
- Nouvelle page desktop routée → `renderer/views/` (après Phase 3.2 ; jusqu'alors `components/` acceptable)
- Pas de nouveau fichier dans `apps/desktop/src/shared/`
- PR structure : mettre à jour [`05-analyse-structure-projet.md`](../superpowers/05-analyse-structure-projet.md) si la cible change

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Colocation `features/billing/` desktop avec logique métier | Violerait ADR 0002 |
| Garder routes legacy mobile « pour compat » | Drift code confirmé (i18n, theme) |
| Big-bang rename tout le repo | Risque >> bénéfice |
| `screens/` mobile immédiat pour tout | Extraire à la prochaine touch feature |

## Références

- [05-analyse-structure-projet.md](../superpowers/05-analyse-structure-projet.md)
- [03-plan-d-action.md](../superpowers/03-plan-d-action.md) Phase 3
- ADR [0001](./0001-monorepo-npm-workspaces.md), [0002](./0002-architecture-hexagonale.md), [0005](./0005-package-shared-contrats.md), [0006](./0006-mobile-expo-import-snapshot.md)
