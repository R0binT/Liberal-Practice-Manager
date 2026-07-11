# ADR 0010 — Email dans le main process (OAuth2 + SMTP)

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `email`, `oauth`, `desktop`

## Contexte

L'application envoie factures et devis par email avec pièces jointes PDF. Les praticiens utilisent Gmail, Outlook, iCloud, Yahoo ou AOL. Les credentials ne doivent jamais transiter par le renderer.

## Décision

**Tout l'envoi email s'exécute dans le main process** via Nodemailer.

### Providers supportés

| Provider | Auth | Configuration |
|---|---|---|
| Gmail | OAuth2 | Credentials app dans variables d'environnement |
| Microsoft (Outlook) | OAuth2 | Idem |
| iCloud / Yahoo / AOL | Mot de passe applicatif | SMTP + secret chiffré en DB |

### Architecture

- Adapter email : `apps/desktop/src/main/adapters/email/`.
- OAuth flow : `adapters/email/oauth2.ts` (main uniquement).
- Config persistée via `PersistencePort.saveEmailOAuth2Config` (chiffrée — ADR 0007).
- Templates email : stockés en DB, éditables depuis l'UI.
- UI renderer : compose modal (rich text safe), déclenche IPC — ne manipule pas SMTP.

### Documentation utilisateur

Guides par provider dans `docs/email/` (Gmail, Outlook, iCloud, Yahoo, AOL).

## Conséquences

### Positives

- Secrets OAuth jamais exposés au renderer.
- Un seul point d'envoi auditable (logs, retry futurs rappels Epic A2).
- Support multi-provider documenté.

### Négatives / dette

- OAuth desktop nécessite configuration dev (client ID/secret en env).
- Pas d'envoi email natif mobile en V1 (hors scope desktop ADR).

### Règles dérivées (obligatoires)

- Pas de Nodemailer ou SMTP dans le renderer/preload.
- Nouveau provider → adapter + doc `docs/email/` + type auth dans stored config.
- HTML destinataire sanitisé avant preview et envoi.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| `mailto:` links seuls | Pas de pièce jointe PDF automatisée |
| Email via service SaaS central | Confidentialité patients, coût |
| OAuth dans le renderer | Fuite tokens |

## Références

- [`apps/desktop/src/main/adapters/email/`](../../apps/desktop/src/main/adapters/email/)
- [`docs/email/README.md`](../email/README.md)
- [`packages/application/src/types/email-stored-config.ts`](../../packages/application/src/types/email-stored-config.ts)
- ADR [0003](./0003-frontiere-ipc-electron.md), [0007](./0007-modele-securite-chiffrement.md)
