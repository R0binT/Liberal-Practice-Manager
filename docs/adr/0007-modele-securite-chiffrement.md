# ADR 0007 — Modèle de sécurité et chiffrement

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `sécurité`, `chiffrement`, `gdpr`

## Contexte

L'application stocke des données personnelles de santé (patients, NIR, notes cliniques, facturation). Menaces :

- accès filesystem sur la machine du praticien ;
- XSS dans le renderer Electron ;
- vol de backup non chiffré ;
- tokens email OAuth en clair.

## Décision

Nous appliquons une **défense en profondeur** :

### 1. Verrouillage applicatif (lockscreen)

- Mot de passe applicatif ou déverrouillage OS (biométrie / session Windows).
- La base reste inaccessible tant que l'app n'est pas déverrouillée.

### 2. Chiffrement des données

| Couche | Mécanisme | Fichiers clés |
|---|---|---|
| Base SQLite | SQLCipher via `better-sqlite3-multiple-ciphers` | `adapters/persistence/database.ts`, `sqlcipher-key.ts` |
| Champs sensibles | Chiffrement applicatif (migration progressive) | `adapters/security/` |
| Clé maître OS-unlock | DEK stockée via **keytar** (credential manager OS) | `adapters/security/os-unlock.ts` |

### 3. Frontière Electron

- `contextIsolation: true`, CSP distincte dev/prod (main process).
- IPC sensible via `handleFromTrustedRenderer` (ADR 0003).
- Pas de rendu HTML non sanitisé pour le contenu utilisateur (preview email safe React).

### 4. Secrets email

- Tokens OAuth et mots de passe applicatifs stockés chiffrés via `PersistencePort.saveEmailOAuth2Config`.

### 5. Données externes

- Seul appel réseau métier par défaut : suggestions d'adresse (API Adresse data.gouv.fr) — documenté dans `SECURITY.md`.

## Conséquences

### Positives

- Données au repos protégées même en cas de copie du fichier `.db`.
- Surface XSS réduite dans le renderer.
- Alignement avec attentes RGPD (minimisation, chiffrement).

### Négatives / dette

- Dépendance native **keytar** (rebuild Electron, ADR 0013).
- Perte du mot de passe / credential OS = perte de données (comportement assumé — pas de backdoor).
- Mobile sans SQLCipher en V1 : snapshot importé est en clair sur l'appareil mobile (responsabilité utilisateur).

### Règles dérivées (obligatoires)

- Toute nouvelle donnée sensible persistée doit passer par les helpers de chiffrement existants ou faire l'objet d'un ADR.
- Pas de secrets en dur dans le code ou le renderer.
- Les tokens Pro / licence ne contournent pas le chiffrement local.
- Factory reset documenté (`npm run reset-app-data`) inclut keytar.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Chiffrement filesystem OS seul | Non portable, non contrôlé par l'app |
| Pas de chiffrement (confiance OS) | Insuffisant pour données santé |
| Cloud HSM | Offline-first, complexité |

## Références

- [`SECURITY.md`](../../SECURITY.md)
- [`apps/desktop/src/main/adapters/security/`](../../apps/desktop/src/main/adapters/security/)
- [`apps/desktop/src/main/adapters/persistence/sqlcipher-key.ts`](../../apps/desktop/src/main/adapters/persistence/sqlcipher-key.ts)
- ADR [0003](./0003-frontiere-ipc-electron.md), [0011](./0011-gdpr-journal-audit.md)
