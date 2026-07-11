# ADR 0013 — Build Electron Forge + Vite

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `build`, `electron`, `vite`, `ci`

## Contexte

L'app desktop combine un processus Node (main), un preload, et un renderer React. Les modules natifs (`better-sqlite3-multiple-ciphers`, `keytar`) doivent fonctionner en dev et dans l'installeur Windows. TinyTeX doit être embarqué pour les PDF.

## Décision

### Outil de packaging

**Electron Forge** avec le plugin **Vite** :

| Config | Rôle |
|---|---|
| `vite.main.config.ts` | Build main process |
| `vite.preload.config.ts` | Build preload |
| `vite.renderer.config.ts` | Build React renderer |
| `forge.config.ts` | Packaging, makers, hooks, ressources extra |

### Modules natifs

- **Externalisés** dans le bundle Vite main (`external: ['better-sqlite3-multiple-ciphers', 'keytar']`).
- **Rebuild** via `electron-rebuild` à l'install (`npm run rebuild`).
- **ASAR unpack** : plugin `autoUnpackNativesPlugin` pour charger les `.node` depuis `app.asar.unpacked`.

### Distribution Windows

- Maker **WiX** pour l'installeur MSI/exe.
- **Electron fuses** configurés pour durcir le binaire packagé.

### Ressources bundlées

- TinyTeX (PDF LaTeX) en `extraResource`.
- Polices Calibri pour PDFKit fallback.

### Scripts racine

- `npm start` / `npm run dev` — développement.
- `npm run package` / `npm run make:win` — build distributable.

## Conséquences

### Positives

- HMR Vite en dev pour le renderer.
- Pipeline Forge standardisé pour releases.
- Natifs gérés de façon reproductible.

### Négatives / dette

- Complexité config (3 vite configs + forge).
- WSL non supporté pour Electron dev (script `assert-not-wsl-electron.cjs`).
- Taille artefact release importante (TinyTeX).

### Règles dérivées (obligatoires)

- Nouvelle dépendance native → ajouter à `external` vite.main + vérifier unpack Forge.
- Pas de bundling de modules natifs dans le renderer/preload.
- CI doit exécuter `npm run check:all` avant merge.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| electron-builder seul | Moins intégré Vite multi-process |
| Webpack | DX inférieure vs Vite pour React |
| Tauri | Réécriture majeure, écosystème natif différent |

## Références

- [`forge.config.ts`](../../forge.config.ts)
- [`vite.main.config.ts`](../../vite.main.config.ts)
- [`scripts/assert-not-wsl-electron.cjs`](../../scripts/assert-not-wsl-electron.cjs)
- ADR [0004](./0004-persistance-sqlite-locale.md), [0009](./0009-generation-pdf-latex-pdfkit.md)
