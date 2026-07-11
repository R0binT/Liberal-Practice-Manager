# ADR 0003 — Frontière IPC Electron (main / preload / renderer)

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `electron`, `sécurité`, `ipc`

## Contexte

Electron expose trois processus avec des niveaux de confiance différents :

- **main** — accès Node.js, filesystem, SQLite, email, PDF ;
- **renderer** — exécute du HTML/JS non fiable (XSS possible) ;
- **preload** — pont minimal entre les deux.

Exposer `ipcRenderer` ou Node.js au renderer serait une faille majeure pour des données patients (PHI).

## Décision

Nous imposons une **séparation stricte à trois processus** :

| Processus | Responsabilités | Interdictions |
|---|---|---|
| `main/` | Persistence, sécurité, email, PDF, IPC handlers | Pas de React |
| `preload/` | `contextBridge.exposeInMainWorld('electronAPI', …)` typé | Pas de logique métier |
| `renderer/` | UI React, i18n, état local UI | Pas de `fs`, pas de SQLite, pas d'IPC direct |

**Canaux IPC :**

- Liste centralisée dans `apps/desktop/src/main/config/constants.ts` (`IPC_CHANNELS`).
- Enregistrement via `apps/desktop/src/main/ipc/index.ts` (controllers par domaine).

**Handlers sensibles :**

- Les opérations critiques (données patients, export, email, sync, billing…) passent par `handleFromTrustedRenderer` (`apps/desktop/src/main/ipc/guards/trustedRenderer.ts`).
- Ce garde-fou vérifie : fenêtre valide, frame principale uniquement, URL `file://` ou localhost dev.

**Renderer → domaine :**

- Le renderer appelle `window.electronAPI.*` (preload) → IPC → controller → use-case.

## Conséquences

### Positives

- Surface d'attaque réduite ; pas de Node dans le renderer.
- Contrats IPC typés et auditables.
- Garde-fou contre les iframes / frames malveillantes.

### Négatives / dette

- Chaque nouvelle capacité nécessite preload + controller + parfois client renderer.
- `handleFromTrustedRenderer` bloque les appels depuis des webviews tierces (comportement voulu).

### Règles dérivées (obligatoires)

- `contextIsolation: true` et pas de `nodeIntegration` dans le renderer.
- Tout nouveau canal IPC sensible utilise `handleFromTrustedRenderer`.
- Pas de `ipcRenderer` importé dans le renderer — uniquement `electronAPI` exposé par preload.
- CSP gérée dans le main process (pas de meta CSP dupliquée dans `index.html`).

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| `nodeIntegration: true` | Exposition Node.js au contenu web |
| `@electron/remote` | API non sandboxée, dépréciée |
| HTTP local entre renderer et main | Overhead, surface réseau inutile |

## Références

- [`apps/desktop/src/preload/preload.ts`](../../apps/desktop/src/preload/preload.ts)
- [`apps/desktop/src/main/ipc/guards/trustedRenderer.ts`](../../apps/desktop/src/main/ipc/guards/trustedRenderer.ts)
- [`apps/desktop/src/main/ipc/index.ts`](../../apps/desktop/src/main/ipc/index.ts)
- ADR [0007](./0007-modele-securite-chiffrement.md)
