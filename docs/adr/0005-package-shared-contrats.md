# ADR 0005 — Package `@practice-manager/shared` comme contrat inter-apps

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `types`, `contrats`, `shared`

## Contexte

Desktop, mobile, application core et serveur de licences manipulent les mêmes entités (Patient, Invoice, BillingSession…). Sans package de contrats unique, les DTOs divergent, les migrations deviennent incohérentes et les imports mobile échouent silencieusement.

## Décision

`@practice-manager/shared` est la **source de vérité** pour tout ce qui traverse une frontière de processus ou d'application :

| Contenu | Exemples |
|---|---|
| Types domaine / DTOs | `Patient`, `Invoice`, `Quote`, `BillingSession` |
| Schéma DB | `SCHEMA_SQL`, `SCHEMA_MIGRATIONS`, `DB_FILENAME` |
| Schéma Postgres (licences) | `POSTGRES_SCHEMA_SQL`, `POSTGRES_SCHEMA_MIGRATIONS` |
| Constantes métier | `CommercialFeatureKey`, `VIEW_FEATURE_REQUIREMENTS` |
| Types de requêtes paginées | `PatientListQuery`, `InvoiceListPageResult`, … |
| Types GDPR / audit | `AuditAction`, `AuditEntityType` |

**Consommation :**

- `@practice-manager/application` importe les types depuis `@practice-manager/shared`.
- Desktop et mobile importent depuis `@practice-manager/shared` — pas de copie locale de types.
- Build : `npm run build:shared` avant les apps qui en dépendent.

**Ce qui ne va PAS dans shared :**

- Logique métier (use-cases).
- Code Electron, React ou React Native.
- Implémentations d'adapters (SQLite, email…).

## Conséquences

### Positives

- Contrats explicites et versionnables.
- Le snapshot `AppDataSnapshot` (export/import) est structuré de façon cohérente.
- Le serveur de licences partage les mêmes enums commerciaux.

### Négatives / dette

- `packages/shared/dist/` doit être regénéré après changement de types (CI doit l'enforcer).
- Risque de « fourre-tout » si on y met de la logique — vigilance en revue.

### Règles dérivées (obligatoires)

- Nouveau champ DB → type TypeScript + migration dans `packages/shared`.
- Pas de type dupliqué dans `apps/desktop/src/shared/` (legacy en cours de migration).
- Breaking change de contrat → migration de données + bump documenté.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Types générés depuis OpenAPI | Pas de backend central pour le cœur métier |
| Duplication desktop/mobile | Divergence garantie |
| Zod schemas seuls comme source | DDL SQLite reste nécessaire en parallèle |

## Références

- [`packages/shared/src/index.ts`](../../packages/shared/src/index.ts)
- [`packages/shared/src/types/`](../../packages/shared/src/types/)
- [`packages/shared/src/schema.ts`](../../packages/shared/src/schema.ts)
- ADR [0001](./0001-monorepo-npm-workspaces.md), [0004](./0004-persistance-sqlite-locale.md)
