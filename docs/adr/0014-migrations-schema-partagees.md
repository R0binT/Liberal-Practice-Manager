# ADR 0014 — Migrations de schéma partagées

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `schema`, `migrations`, `sqlite`, `postgres`

## Contexte

Le schéma évolue (sync, rappels, GDPR, champs facturation). Desktop et mobile doivent appliquer les mêmes changements structurels. Le serveur de licences utilise Postgres avec un schéma miroir partiel.

## Décision

### SQLite (clients)

1. **DDL initial** : `SCHEMA_SQL` dans `packages/shared/src/schema.ts`.
2. **Migrations incrémentales** : tableau `SCHEMA_MIGRATIONS` (strings SQL) dans le même fichier.
3. **Application** : l'adapter desktop exécute `SCHEMA_SQL` puis chaque migration séquentiellement au démarrage.
4. **Idempotence** : chaque migration est exécutée dans un try/catch — les migrations `ALTER TABLE ADD COLUMN` échouent silencieusement si la colonne existe déjà.

### Postgres (serveur licences)

- `POSTGRES_SCHEMA_SQL` + `POSTGRES_SCHEMA_MIGRATIONS` dans `packages/shared/src/postgres-schema.ts`.
- Appliqués via script `scripts/apply-practice-postgres-schema.ts`.

### Processus de changement

1. Modifier `SCHEMA_SQL` pour les **nouvelles installations**.
2. Ajouter une entrée **à la fin** de `SCHEMA_MIGRATIONS` pour les bases existantes.
3. Mettre à jour les types TypeScript dans `@practice-manager/shared`.
4. Mettre à jour `AppDataSnapshot` si l'export/import est impacté.
5. Documenter dans la PR ; ADR si changement structurel majeur.

## Conséquences

### Positives

- Une seule liste de migrations pour desktop et mobile.
- Nouvelles installs et upgrades convergent vers le même schéma.
- Migrations SQL reviewables en diff Git.

### Négatives / dette

- Pas de numérotation/version explicite par migration (ordre du tableau = version).
- try/catch masque parfois de vraies erreurs SQL — les migrations doivent rester simples.
- Pas de rollback automatique.

### Règles dérivées (obligatoires)

- **Jamais** modifier une migration déjà déployée en production — ajouter une nouvelle entrée.
- Toute FK / index nouveau → entrée dans `SCHEMA_SQL` **et** migration si table/colonne existait avant.
- Tester upgrade depuis DB seedée version N-1 avant merge.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Flyway / Liquibase | Overkill pour SQLite embarqué |
| Version entière en meta sans SQL explicite | Moins lisible en revue |
| Migrations par app (desktop vs mobile) | Divergence garantie |

## Références

- [`packages/shared/src/schema.ts`](../../packages/shared/src/schema.ts)
- [`packages/shared/src/postgres-schema.ts`](../../packages/shared/src/postgres-schema.ts)
- [`apps/desktop/src/main/adapters/persistence/schema.ts`](../../apps/desktop/src/main/adapters/persistence/schema.ts)
- ADR [0004](./0004-persistance-sqlite-locale.md), [0005](./0005-package-shared-contrats.md)
