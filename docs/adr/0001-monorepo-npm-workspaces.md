# ADR 0001 — Monorepo npm workspaces

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `architecture`, `monorepo`, `organisation`

## Contexte

Le produit cible deux clients (desktop Electron, mobile Expo) plus des briques partagées (types, domaine, serveur de licences). Dupliquer types, schéma DB et logique métier entre dépôts séparés entraînerait des divergences et des régressions coûteuses.

Il faut une structure qui :

- isole les **applications déployables** des **bibliothèques réutilisables** ;
- permet un seul `npm install` et des scripts racine (`npm start`, `npm run mobile`) ;
- reste compatible avec la CI et Electron Forge.

## Décision

Nous adoptons un **monorepo npm workspaces** avec la répartition suivante :

| Emplacement | Rôle |
|---|---|
| `apps/desktop/` | Application Electron (main, preload, renderer) |
| `packages/shared/` | Contrats, schéma SQLite, constantes (`@practice-manager/shared`) |
| `packages/application/` | Cœur hexagonal : use-cases et ports (`@practice-manager/application`) |
| `packages/mobile/` | Application Expo / React Native (`@practice-manager/mobile`) |
| `packages/license-server/` | Serveur de licences Pro (optionnel, déployable séparément) |
| `docs/` | Documentation utilisateur, ADR, feuille de route |
| `scripts/` | Utilitaires build, seed, reset, CI |

Les dépendances inter-packages utilisent les noms workspace (`@practice-manager/*`).

## Conséquences

### Positives

- Un seul dépôt, une seule source de vérité pour le schéma et les types.
- Refactors cross-plateforme possibles en une PR.
- Scripts racine unifiés pour dev et CI.

### Négatives / dette

- Temps de build et taille du clone plus élevés qu'un repo unique-app.
- Risque de couplage si des packages importent des détails Electron dans le core (interdit par ADR 0002).

### Règles dérivées (obligatoires)

- Toute logique métier partagée va dans `packages/application`, pas dans `apps/desktop`.
- Tout type ou DDL partagé va dans `packages/shared`.
- Les apps ne dupliquent pas les types déjà présents dans `@practice-manager/shared`.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Multi-repo (desktop + mobile séparés) | Synchronisation schéma/types trop coûteuse |
| Turborepo / Nx | Complexité additionnelle non justifiée à cette échelle |
| Lerna indépendant | npm workspaces natif suffit pour ce monorepo |

## Références

- [`README-MONOREPO.md`](../../README-MONOREPO.md)
- [`package.json`](../../package.json) (workspaces)
- [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
