# ADR 0015 — Stratégie de tests

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `tests`, `qualité`, `ci`

## Contexte

Le projet mélange logique métier pure, adapters natifs et UI Electron. Il faut un filet de sécurité proportionné sans bloquer la vélocité sur des e2e lourds en dev quotidien.

## Décision

### Pyramide de tests

| Niveau | Outil | Cible | Quand |
|---|---|---|---|
| **Unitaire** | Jest + ts-jest | Use-cases, helpers sécurité, sync adapters | Obligatoire pour logique métier nouvelle/modifiée |
| **Type-check** | `tsc --noEmit` | Monorepo entier | CI (`npm run check:all`) |
| **Lint / format** | ESLint + Prettier | Tout TS/TSX | CI + pre-commit local |
| **E2E** | Playwright | Scripts CI (`scripts/run-e2e-ci.cjs`) | CI release / nightly — pas workflow dev principal |

### Emplacements

- `packages/application/src/__tests__/` — use-cases (Patient, GDPR, …).
- `apps/desktop/src/main/adapters/**/__tests__/` — sécurité, sync, adapters critiques.
- Config racine : `jest.config.cjs`.

### Gate CI

`npm run check:all` = lint + format + Jest (coverage) + TypeScript.

### Ce qui n'est pas requis (YAGNI)

- Couverture 100 % UI renderer.
- Tests d'intégration SQLite complets pour chaque écran.
- E2E Playwright en local obligatoire avant chaque commit.

## Conséquences

### Positives

- Use-cases testables sans Electron.
- CI attrape régressions types et métier.
- Coût dev raisonnable.

### Négatives / dette

- Couverture renderer / IPC limitée.
- Modules natifs mockés en unit — bugs ABI possibles en prod (mitigé par rebuild + packaging tests manuels).

### Règles dérivées (obligatoires)

- Nouveau use-case public → tests unitaires dans `__tests__/` (pattern Given-When-Then / Arrange-Act-Assert).
- Bug fix métier → test de non-régression.
- PR ne merge pas si `npm run check:all` échoue.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Vitest partout | Jest déjà en place et fonctionnel |
| E2E Spectron | Déprécié, remplacé par Playwright |
| Pas de tests unitaires | Trop risqué pour GDPR/billing |

## Références

- [`jest.config.cjs`](../../jest.config.cjs)
- [`packages/application/src/__tests__/`](../../packages/application/src/__tests__/)
- [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
- ADR [0002](./0002-architecture-hexagonale.md)
