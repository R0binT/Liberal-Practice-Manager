# ADR 0019 — Sync 1.0 : liaison appareil et handshake versionné

- **Statut :** Accepté
- **Date :** 2026-12-12
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `sync`, `security`, `mobile`, `desktop`

## Contexte

L’épic Sync 1.0 (voir [`PRODUCT-EXECUTION-ROADMAP.md`](../PRODUCT-EXECUTION-ROADMAP.md)) doit relier un poste desktop et un mobile sans exposer le fichier SQLite brut. ADR 0006 couvre l’import snapshot JSON ; ce ADR cadré le **modèle de liaison appareil** et le **contrat handshake** pour le transport HTTP signé.

## Décision

1. **Identité appareil** — Chaque client configure un `deviceId` opaque (UUID recommandé) et un `authToken` délivré par le backend de sync (hors scope : provisioning UI portail). Le token ne transite pas dans les logs applicatifs.
2. **Handshake versionné** — Avant push/pull, le client appelle `POST {endpoint}/sync/handshake` avec `SYNC_PROTOCOL_VERSION` (v1) et `clientKind` (`desktop` | `mobile`). Le serveur répond `accepted` + capacités ou `rejectionReason`.
3. **Requêtes signées** — Push/pull/handshake utilisent les en-têtes `X-Device-Id`, `X-Request-Id`, `X-Request-Timestamp`, `X-Request-Signature` (HMAC-SHA256 du token) et `X-Sync-Protocol-Version`, avec garde anti-rejeu locale (`LocalSyncReplayGuard`).
4. **Meta SQLite** — Les clés `SYNC_META_KEYS` dans `@practice-manager/shared` stockent configuration, `lastSuccessAt`, `lastFailureAt`, erreur, version négociée et compteur de conflits non résolus.
5. **Gating** — Desktop : IPC `sync:*` + entitlement Pro (`ADVANCED_SYNC`). Rollout UI : `VITE_ENABLE_BACKEND_SYNC`. Mobile : composition `MobileSyncService` + `EXPO_PUBLIC_ENABLE_BACKEND_SYNC` ; push/pull mobile restent à implémenter.

## Conséquences

### Positives

- Contrat unique desktop/mobile dans `packages/shared`.
- Statut sync observable (succès, échec, conflit) avant backend production complet.

### Négatives / dette

- Pas encore de portail d’enregistrement appareil ni rotation de token.
- Mobile : token sync en clair dans `meta` (stub) — à durcir avec SecureStore avant prod.
- Application des changements distants sur mobile non livrée dans cette fondation.

## Alternatives considérées

- **Compte utilisateur + OAuth device flow** — reporté (complexité portail).
- **Sync uniquement par snapshot JSON** — conservé comme fallback (ADR 0006), insuffisant pour sync incrémentale.