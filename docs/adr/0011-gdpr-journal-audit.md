# ADR 0011 — Conformité GDPR et journal d'audit

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `gdpr`, `audit`, `conformité`

## Contexte

L'application traite des données personnelles de patients (UE / France). Obligations :

- traçabilité des accès et modifications ;
- droit à la portabilité (export) ;
- droit à l'effacement ;
- politiques de rétention ;
- documentation DPIA / ROPA.

## Décision

### Journal d'audit

- **Port applicatif** : `AuditPort` (`packages/application/src/ports/audit-port.ts`).
- **Use-cases** appellent `auditPort.log(action, entityType, entityId?, details?)` — pas d'écriture directe depuis l'UI.
- **Règle PII** : les `details` ne contiennent **pas** de données personnelles identifiables (sanitisation dans `AuditService` côté adapter).
- **Persistance** : table audit via `PersistencePort.insertAuditLog` / purge via `purgeExpiredAuditLogs`.

### Use-cases GDPR

`GdprUseCases` dans `@practice-manager/application` centralise :

- export des données patient (portabilité) ;
- effacement patient (droit à l'oubli) ;
- politiques de rétention ;
- stockage métadonnées DPIA / ROPA.

### UI

- Vue GDPR dédiée dans le renderer (export, effacement, rétention, docs).
- Actions sensibles passent par IPC → use-cases (ADR 0003).

### Rétention

- Durée configurable ; purge automatique des logs expirés via use-case / job planifié.

## Conséquences

### Positives

- Traçabilité conforme sans exposer PII dans les logs d'audit.
- Logique GDPR testable unitairement.
- Séparation claire audit vs métier.

### Négatives / dette

- Discipline requise : chaque nouvelle mutation sensible doit appeler `AuditPort`.
- Export GDPR doit rester aligné avec `AppDataSnapshot` (ADR 0006).

### Règles dérivées (obligatoires)

- Nouvelle entité mutable → action `AuditAction` + appel audit dans le use-case.
- Jamais de nom/email patient dans le champ `details` du log.
- Effacement patient = cascade documentée (FK SQLite + cleanup fichiers si applicable).

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Logs console seuls | Non conforme, non persistant |
| Audit avec PII complète | Risque en cas de fuite de DB |
| Service GDPR cloud | Offline-first |

## Références

- [`packages/application/src/ports/audit-port.ts`](../../packages/application/src/ports/audit-port.ts)
- [`packages/application/src/use-cases/gdpr-use-cases.ts`](../../packages/application/src/use-cases/gdpr-use-cases.ts)
- [`apps/desktop/src/main/adapters/audit/audit.ts`](../../apps/desktop/src/main/adapters/audit/audit.ts)
- ADR [0002](./0002-architecture-hexagonale.md), [0007](./0007-modele-securite-chiffrement.md)
