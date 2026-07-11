# ADR 0002 — Architecture hexagonale (`@practice-manager/application`)

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `architecture`, `hexagonal`, `domaine`

## Contexte

La logique métier (patients, rendez-vous, facturation, GDPR, rappels) ne doit pas dépendre d'Electron, de React, d'Expo ou de SQLite. Sinon :

- le mobile ne pourrait pas réutiliser les règles métier ;
- les tests seraient lents et couplés au runtime desktop ;
- les changements UI entraîneraient des régressions domaine.

## Décision

Nous appliquons une **architecture hexagonale (ports & adapters)** :

```
┌─────────────────────────────────────────────────────────┐
│  Driving adapters (UI, IPC, CLI)                        │
│  apps/desktop/renderer, apps/desktop/main/ipc, mobile   │
└──────────────────────────┬──────────────────────────────┘
                           │ appelle
┌──────────────────────────▼──────────────────────────────┐
│  @practice-manager/application                          │
│  • use-cases (PatientUseCases, GdprUseCases, …)         │
│  • ports sortants (PersistencePort, AuditPort, …)       │
└──────────────────────────┬──────────────────────────────┘
                           │ implémenté par
┌──────────────────────────▼──────────────────────────────┐
│  Driven adapters                                        │
│  • SQLite (desktop), expo-sqlite (mobile)               │
│  • email, PDF, audit, sécurité (desktop main)           │
└─────────────────────────────────────────────────────────┘
```

**Règles :**

1. `packages/application` n'importe **aucune** dépendance Electron, React ou React Native.
2. Les **use-cases** orchestrent la logique ; ils reçoivent des ports en injection (composition root).
3. Le **composition root** desktop est `apps/desktop/src/main/composition/` + `persistence.ts`.
4. Le **composition root** mobile est `packages/mobile/src/composition/root.ts`.
5. Le renderer et le mobile passent par une couche **`application-client/`** (gateways fins) — pas d'accès DB direct depuis l'UI.

## Conséquences

### Positives

- Logique métier testable unitairement avec des mocks de ports.
- Mobile et desktop partagent les mêmes invariants.
- Frontières claires pour les revues de PR.

### Négatives / dette

- `PersistencePort` est large ; le mobile implémente l'interface complète avec des `notImplemented` sur certaines méthodes (dette documentée dans le README hexagonal mobile).
- Overhead de wiring (composition roots) pour les petites features.

### Règles dérivées (obligatoires)

- Nouvelle règle métier → use-case ou extension d'un use-case existant dans `packages/application`.
- Nouveau stockage / API externe → nouveau adapter dans `apps/desktop/src/main/adapters/` ou `packages/mobile/src/adapters/`, jamais dans le renderer.
- Les controllers IPC ne contiennent pas de logique métier : ils valident, appellent un use-case, renvoient le résultat.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Logique métier dans les controllers IPC | Couplage Electron, non réutilisable mobile |
| Redux/store comme couche domaine | Mélange état UI et règles métier |
| Microservices backend central | Contrainte offline-first et confidentialité des données santé |

## Références

- [`packages/application/src/persistence-port.ts`](../../packages/application/src/persistence-port.ts)
- [`packages/application/src/use-cases/`](../../packages/application/src/use-cases/)
- [`apps/desktop/src/main/composition/`](../../apps/desktop/src/main/composition/)
- [`packages/mobile/src/hexagonal/README.md`](../../packages/mobile/src/hexagonal/README.md)
- ADR [0003](./0003-frontiere-ipc-electron.md), [0006](./0006-mobile-expo-import-snapshot.md)
