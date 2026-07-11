# ADR 0004 — Persistance SQLite locale

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `persistance`, `sqlite`, `offline-first`

## Contexte

L'application gère des données de santé et de facturation pour des praticiens libéraux. Contraintes :

- **Offline-first** — fonctionnement sans connexion internet ;
- **Confidentialité** — données hébergées localement sur la machine du praticien ;
- **Performance** — listes paginées, agrégations (revenu mensuel) ;
- **Portabilité** — export/import pour sauvegarde et migration vers mobile.

## Décision

Nous utilisons **SQLite** comme moteur de persistance unique côté clients :

| Plateforme | Driver | Fichier | Chiffrement |
|---|---|---|---|
| Desktop | `better-sqlite3-multiple-ciphers` | `facturation.db` (user data dir) | SQLCipher + chiffrement champs sensibles (ADR 0007) |
| Mobile | `expo-sqlite` | DB locale app | Pas de SQLCipher (snapshot importé déchiffré) |

**Architecture :**

- Le schéma canonique (`SCHEMA_SQL`) et le nom de fichier (`DB_FILENAME`) vivent dans `@practice-manager/shared`.
- L'adapter desktop implémente `PersistencePort` dans `apps/desktop/src/main/adapters/persistence/`.
- L'adapter mobile implémente le même port dans `packages/mobile/src/adapters/persistence/`.
- Les requêtes paginées et agrégations sont exécutées **côté adapter** (pas de chargement complet en mémoire UI).

**Transactions :**

- Les opérations multi-tables passent par `PersistencePort.runInTransaction`.

## Conséquences

### Positives

- Base relationnelle mature, un seul fichier à sauvegarder.
- Requêtes SQL performantes pour pagination et analytics.
- Schéma partagé garantit la compatibilité desktop ↔ mobile (via snapshot JSON).

### Négatives / dette

- Module natif (`better-sqlite3-multiple-ciphers`) : rebuild Electron obligatoire (ADR 0013).
- Pas de requêtes concurrentes multi-processus (acceptable pour app desktop single-user).
- Le mobile n'ouvre pas directement `facturation.db` chiffré — import JSON uniquement (ADR 0006).

### Règles dérivées (obligatoires)

- Pas de second ORM ou couche query builder — SQL explicite dans les adapters.
- Toute modification de schéma passe par `@practice-manager/shared` + migrations (ADR 0014).
- Pas d'accès SQLite depuis le renderer.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| PostgreSQL local (Docker) | Trop lourd pour praticiens non techniques |
| IndexedDB / Dexie | Requêtes relationnelles et migrations plus fragiles |
| Cloud DB obligatoire | Conflit confidentialité / offline |
| Fichiers JSON plats | Pas de contraintes FK, requêtes analytics difficiles |

## Références

- [`packages/shared/src/schema.ts`](../../packages/shared/src/schema.ts)
- [`apps/desktop/src/main/adapters/persistence/database.ts`](../../apps/desktop/src/main/adapters/persistence/database.ts)
- [`packages/mobile/src/adapters/persistence/mobile-sqlite-persistence.ts`](../../packages/mobile/src/adapters/persistence/mobile-sqlite-persistence.ts)
- [`packages/application/src/persistence-port.ts`](../../packages/application/src/persistence-port.ts)
- ADR [0005](./0005-package-shared-contrats.md), [0007](./0007-modele-securite-chiffrement.md), [0014](./0014-migrations-schema-partagees.md)
