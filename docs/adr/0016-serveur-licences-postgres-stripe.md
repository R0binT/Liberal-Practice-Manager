# ADR 0016 — Serveur de licences (Postgres + Stripe)

- **Statut :** Superseded
- **Date :** 2026-07-11
- **Superseded :** 2026-12-14 — product is MIT open source; `packages/license-server` removed; no paid license activation.
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `licensing`, `commercial`, `infra`, `superseded`

## Contexte

La version Pro nécessite activation et vérification de licence sans exposer la logique de paiement dans l'app desktop. Le desktop reste offline-first avec une période de grâce (ADR 0008).

## Décision

### Package dédié

`packages/license-server/` — service **déployable séparément** du client desktop (pas embarqué dans l'installeur).

### Stack serveur

| Composant | Choix |
|---|---|
| Base | **PostgreSQL** |
| Schéma | `POSTGRES_SCHEMA_*` dans `@practice-manager/shared` |
| Paiements | **Stripe** (abonnement ou lifetime selon `CommercialPaymentModel`) |
| API | Endpoints activate / verify (contrat versionné) |

### Flux client

1. L'utilisateur Pro active via token / compte.
2. Le desktop stocke `CommercialAccessSnapshot` localement (chiffré).
3. Reverification périodique contre le serveur.
4. **Offline grace : 72 h** sans serveur — puis downgrade ou blocage features Pro selon policy.

### Séparation des responsabilités

- Le serveur **ne stocke pas** les données patients.
- Il gère uniquement entitlements, tokens, facturation Stripe.
- Checklist déploiement : `docs/pro-license-server-checklist.md`.

## Conséquences

### Positives

- Données patients restent locales.
- Modèle commercial centralisé et auditable.
- Types commercial partagés avec le client (ADR 0005).

### Négatives / dette

- Infra à opérer (Postgres, Stripe webhooks, HTTPS).
- Dépendance réseau pour activation initiale et reverification.

### Règles dérivées (obligatoires)

- Pas de clé Stripe ou secret serveur dans le repo client.
- Changement de contrat API → versionner + ADR si breaking.
- Le client doit rester fonctionnel en Free sans serveur de licences.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Licence fichier signé offline seul | Rotation révoquée difficile |
| Gumroad / LemonSqueezy sans serveur propre | Moins de contrôle entitlements |
| Auth0 + metadata | Coût, complexité pour scope actuel |

## Références

- [`packages/license-server/`](../../packages/license-server/)
- [`docs/pro-license-server-checklist.md`](../pro-license-server-checklist.md)
- [`packages/shared/src/postgres-schema.ts`](../../packages/shared/src/postgres-schema.ts)
- ADR [0008](./0008-gating-commercial-free-pro.md)
