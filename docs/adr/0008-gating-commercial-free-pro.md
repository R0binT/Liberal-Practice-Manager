# ADR 0008 — Gating commercial Free / Pro

- **Statut :** Superseded
- **Date :** 2026-07-11
- **Superseded :** 2026-12-14 — product is MIT open source; no Free/Pro tiers or license gating.
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `commercial`, `licensing`, `produit`, `superseded`

## Contexte

Le produit propose une version **Free** (gestion courante) et **Pro** (fonctionnalités avancées). Il faut :

- définir clairement ce qui est gratuit vs payant ;
- empêcher le contournement côté client (localStorage, navigation directe) ;
- supporter activation en ligne avec tolérance offline.

## Décision

### Modèle de tiers

| Tier | Fonctionnalités (clés) |
|---|---|
| **Free** | `core-patients`, `core-appointments` |
| **Pro** | Historique factures/devis, analytics (revenu mensuel), exports avancés, sync, config email avancée |

Les clés sont définies dans `CommercialFeatureKey` (`@practice-manager/shared`).

### Cartographie vues ↔ features

`VIEW_FEATURE_REQUIREMENTS` associe certaines vues (`invoice-history`, `monthly-revenue`, …) à une clé Pro.

### Enforcement (obligatoire à deux niveaux)

1. **UI** — routes verrouillées, badges Pro, navigation désactivée (`commercial-access-outlet.tsx`).
2. **Runtime (main)** — `ensureEntitled(CommercialFeatureKey.…)` dans les controllers IPC Pro (`sync`, `calendar`, `doctolib`, `email`, exports). Le snapshot licence est persisté en meta SQLite (`commercial:licenseSnapshot`) via `commercial:setSnapshot` / `getSnapshot`, pas seulement `localStorage` renderer. `offline-dev-key` est rejeté si `app.isPackaged` / build production.

### Activation licence

- Serveur de licences optionnel (ADR 0016) : activate / verify via token.
- **Grace period offline :** 72 h sans reverification serveur.
- **Dev uniquement :** preview d'entitlement via override local — **désactivé en production** (`isEnforcementEnabled`).

### Snapshot commercial

`CommercialAccessSnapshot` (shared) est la structure canonique : tier, features, dates de vérification, source.

## Conséquences

### Positives

- Frontière produit explicite et testable.
- Types partagés évitent les divergences desktop / serveur de licences.
- UX cohérente (badges, locked views).

### Négatives / dette

- Chaque nouvelle feature Pro doit être enregistrée (clé + garde UI + garde runtime).
- Risque de frustration si une feature Free devient Pro sans communication (changement = ADR ou note produit).

### Règles dérivées (obligatoires)

- Nouvelle capability Pro → ajouter `CommercialFeatureKey` + garde dans controller IPC concerné.
- Pas de `localStorage` pour simuler Pro en build production.
- Les tests peuvent mocker `CommercialAccessSnapshot` — pas de bypass silencieux dans le code livré.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Gating UI seul | Contournable via DevTools / IPC |
| Abonnement sans offline grace | UX dégradée pour praticiens sans réseau |
| Feature flags cloud | Conflit offline-first |

## Références

- [`packages/shared/src/types/commercial-access.ts`](../../packages/shared/src/types/commercial-access.ts)
- [`apps/desktop/src/renderer/lib/commercial-access.ts`](../../apps/desktop/src/renderer/lib/commercial-access.ts)
- [`apps/desktop/src/renderer/routes/commercial-access-outlet.tsx`](../../apps/desktop/src/renderer/routes/commercial-access-outlet.tsx)
- ADR [0016](./0016-serveur-licences-postgres-stripe.md)
