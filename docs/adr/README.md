# Architecture Decision Records (ADR)

Ce dossier recense les **décisions d'architecture** du projet **Liberal Practice Manager**.
Chaque ADR documente un choix technique important, son contexte, les alternatives écartées et les conséquences.

## Pourquoi des ADR ?

- **Traçabilité** — comprendre *pourquoi* le code est structuré ainsi, pas seulement *comment*.
- **Cadrage** — éviter les dérives (nouvelle couche, nouveau package, contournement IPC…) sans décision explicite.
- **Onboarding** — accélérer la montée en compétence des contributeurs.
- **Revue** — base objective pour les PR qui touchent l'architecture.

## Processus

1. **Identifier** une décision structurante (voir critères ci-dessous).
2. **Copier** le modèle [`0000-adr-template.md`](./0000-adr-template.md).
3. **Numéroter** le fichier : `NNNN-titre-court-en-kebab-case.md` (ex. `0016-sync-bidirectional.md`).
4. **Statut initial** : `Proposé` → revue en PR → `Accepté`.
5. **Mettre à jour** [`README.md`](./README.md) (index ci-dessous).
6. **Superséder** plutôt que modifier rétroactivement : créer un nouvel ADR qui référence l'ancien.

### Quand créer un ADR ?

| Créer un ADR | Pas besoin d'ADR |
|---|---|
| Nouveau package ou couche applicative | Correction de bug dans une décision existante |
| Changement de frontière de sécurité (IPC, chiffrement) | Refactor interne sans changement de contrat |
| Nouveau canal de persistance ou de sync | Renommage, style, lint |
| Changement de modèle commercial / licensing | Ajout d'un écran dans une vue existante |
| Nouvelle dépendance native ou infra build | Mise à jour de patch d'une lib existante |

### Cycle de vie des statuts

| Statut | Signification |
|---|---|
| **Proposé** | En discussion ; ne pas implémenter comme norme avant acceptation. |
| **Accepté** | Décision en vigueur ; le code doit s'y conformer. |
| **Déprécié** | Encore présent mais ne pas étendre ; remplacer progressivement. |
| **Supersédé** | Remplacé par un ADR plus récent (lien explicite). |

## Index des ADR

| # | Titre | Statut | Date |
|---|---|---|---|
| [0001](./0001-monorepo-npm-workspaces.md) | Monorepo npm workspaces | Accepté | 2026-07-11 |
| [0002](./0002-architecture-hexagonale.md) | Architecture hexagonale (`@practice-manager/application`) | Accepté | 2026-07-11 |
| [0003](./0003-frontiere-ipc-electron.md) | Frontière IPC Electron (main / preload / renderer) | Accepté | 2026-07-11 |
| [0004](./0004-persistance-sqlite-locale.md) | Persistance SQLite locale | Accepté | 2026-07-11 |
| [0005](./0005-package-shared-contrats.md) | Package `@practice-manager/shared` comme contrat inter-apps | Accepté | 2026-07-11 |
| [0006](./0006-mobile-expo-import-snapshot.md) | Application mobile Expo et import snapshot JSON | Accepté | 2026-07-11 |
| [0007](./0007-modele-securite-chiffrement.md) | Modèle de sécurité et chiffrement | Accepté | 2026-07-11 |
| [0008](./0008-gating-commercial-free-pro.md) | Gating commercial Free / Pro | Accepté | 2026-07-11 |
| [0009](./0009-generation-pdf-latex-pdfkit.md) | Génération PDF (LaTeX + fallback PDFKit) | Accepté | 2026-07-11 |
| [0010](./0010-email-main-process-oauth-smtp.md) | Email dans le main process (OAuth2 + SMTP) | Accepté | 2026-07-11 |
| [0011](./0011-gdpr-journal-audit.md) | Conformité GDPR et journal d'audit | Accepté | 2026-07-11 |
| [0012](./0012-internationalisation-i18next.md) | Internationalisation (i18next, français par défaut) | Accepté | 2026-07-11 |
| [0013](./0013-build-electron-forge-vite.md) | Build Electron Forge + Vite | Accepté | 2026-07-11 |
| [0014](./0014-migrations-schema-partagees.md) | Migrations de schéma partagées | Accepté | 2026-07-11 |
| [0015](./0015-strategie-tests.md) | Stratégie de tests | Accepté | 2026-07-11 |
| [0016](./0016-serveur-licences-postgres-stripe.md) | Serveur de licences (Postgres + Stripe) | Accepté | 2026-07-11 |
| [0018](./0018-conventions-structure-renderer-mobile.md) | Conventions structure renderer (desktop) et mobile | Accepté | 2026-07-11 |
| [0019](./0019-sync-device-binding.md) | Sync 1.0 — liaison appareil et handshake versionné | Accepté | 2026-12-12 |

## Liens utiles

- [`CONTRIBUTING.md`](../../CONTRIBUTING.md) — conventions de contribution et structure du projet.
- [`README-MONOREPO.md`](../../README-MONOREPO.md) — organisation des workspaces.
- [`docs/PRODUCT-EXECUTION-ROADMAP.md`](../PRODUCT-EXECUTION-ROADMAP.md) — feuille de route produit (épics futurs).
- [`SECURITY.md`](../../SECURITY.md) — politique de sécurité et signalement de vulnérabilités.

## Format

Chaque ADR suit le modèle Michael Nygard :

1. **Contexte** — forces en jeu, contraintes métier/techniques.
2. **Décision** — ce que nous faisons.
3. **Conséquences** — impacts positifs, négatifs, et dette assumée.
4. **Alternatives considérées** — options écartées et pourquoi.

Les ADR sont rédigés en **français** (langue du projet et des praticiens cibles).
