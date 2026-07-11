# ADR 0006 — Application mobile Expo et import snapshot JSON

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `mobile`, `expo`, `sync`, `offline-first`

## Contexte

Les praticiens ont besoin d'accéder à leurs données en déplacement. Contraintes :

- Réutiliser le cœur métier (`@practice-manager/application`) ;
- Respecter le chiffrement desktop (SQLCipher) sans embarquer keytar/SQLCipher sur mobile ;
- Livrer une V1 mobile sans infrastructure sync cloud complexe.

La feuille de route prévoit une sync bidirectionnelle (Epic A1) — il faut cadrer l'état actuel vs futur.

## Décision

**Stack mobile :** Expo / React Native dans `packages/mobile/`, avec la même séparation hexagonale que le desktop (voir ADR 0002).

**Transfert de données (état actuel — V1) :**

- Le desktop exporte un **`AppDataSnapshot` JSON déchiffré** via `PersistencePort.exportData()`.
- Le mobile importe ce snapshot via l'écran Sauvegarde (`app/backup`).
- Contenu restauré : patients, sessions, praticien, factures, devis, compteurs meta.
- **Le fichier brut `facturation.db` n'est pas supporté** sur mobile.

**Sync live :**

- **Non implémentée** à ce stade. Les tables `sync_changes` existent dans le schéma (préparation Epic A1) mais le transport n'est pas actif.
- Toute future sync doit passer par des contrats versionnés dans `@practice-manager/shared` et des use-cases dédiés — pas de logique ad hoc dans l'UI.

## Conséquences

### Positives

- Mobile utilisable sans serveur cloud.
- Pas de gestion de clés SQLCipher sur mobile en V1.
- Le snapshot JSON sert aussi de format de sauvegarde / portabilité.

### Négatives / dette

- Import manuel (pas de sync temps réel).
- `MobileSqlitePersistence` implémente un `PersistencePort` complet avec des méthodes `notImplemented` pour certaines écritures avancées.
- Risque de données stale entre desktop et mobile jusqu'à la sync A1.

### Règles dérivées (obligatoires)

- Nouvelle entité exportable → étendre `AppDataSnapshot` dans `@practice-manager/application` + types shared.
- Pas de lecture directe du `.db` desktop sur mobile.
- L'UI mobile passe par `src/application-client/` (gateways), jamais par expo-sqlite directement depuis les composants.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Copier `facturation.db` sur mobile | SQLCipher + keytar non disponibles de façon fiable |
| Firebase / Supabase sync immédiate | Contrainte confidentialité, coût infra, offline |
| App mobile standalone sans shared core | Duplication métier |

## Références

- [`packages/mobile/src/hexagonal/README.md`](../../packages/mobile/src/hexagonal/README.md)
- [`packages/mobile/docs/desktop-snapshot-import.md`](../../packages/mobile/docs/desktop-snapshot-import.md)
- [`packages/application/src/types/app-data-snapshot.ts`](../../packages/application/src/types/app-data-snapshot.ts)
- [`docs/PRODUCT-EXECUTION-ROADMAP.md`](../PRODUCT-EXECUTION-ROADMAP.md) (Epic A1)
- ADR [0002](./0002-architecture-hexagonale.md), [0004](./0004-persistance-sqlite-locale.md)
