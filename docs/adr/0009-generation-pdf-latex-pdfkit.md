# ADR 0009 — Génération PDF (LaTeX + fallback PDFKit)

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `pdf`, `facturation`, `desktop`

## Contexte

Les factures et devis doivent être **professionnels** ( mise en page soignée, signature praticien ) et **fiables** offline. Les praticiens n'installent pas manuellement TeX Live.

## Décision

**Double moteur PDF** dans le main process uniquement :

| Moteur | Rôle | Fichiers |
|---|---|---|
| **LaTeX / TinyTeX** | Moteur **principal** — qualité typographique | `adapters/pdf/latex.ts` |
| **PDFKit** | **Fallback** si LaTeX indisponible ou échec | `adapters/pdf/pdfkit.ts` |

**Comportement :**

- Par défaut `useLatex = true` dans le flux IPC PDF.
- TinyTeX installé via `postinstall` ; bundlé comme ressource extra dans le package Forge (`forge.config.ts`).
- Polices Calibri incluses pour le fallback PDFKit.
- Génération et sauvegarde **uniquement dans le main process** (controller `ipc/controllers/pdf.ts`).
- Validation des chemins temporaires PDF avant nettoyage (sécurité).

## Conséquences

### Positives

- Qualité d'impression professionnelle quand LaTeX est disponible.
- L'app reste utilisable si LaTeX échoue (PDFKit).
- Pas de dépendance PDF dans le renderer.

### Négatives / dette

- Taille du package augmentée (TinyTeX).
- Temps de génération LaTeX > PDFKit.
- Maintenance de deux templates (LaTeX + PDFKit).

### Règles dérivées (obligatoires)

- Toute modification de mise en page facture/devis doit mettre à jour **les deux** moteurs ou documenter l'écart.
- Pas de génération PDF côté renderer.
- Les PDF temporaires passent par des chemins gérés et validés.

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| PDFKit seul | Qualité visuelle insuffisante pour documents officiels |
| LaTeX seul sans fallback | Risque blocage si TinyTeX corrompu |
| HTML → PDF (Puppeteer) | Lourd, dépendance Chromium supplémentaire |
| Service cloud PDF | Offline-first, confidentialité |

## Références

- [`apps/desktop/src/main/adapters/pdf/index.ts`](../../apps/desktop/src/main/adapters/pdf/index.ts)
- [`apps/desktop/src/main/ipc/controllers/pdf.ts`](../../apps/desktop/src/main/ipc/controllers/pdf.ts)
- [`forge.config.ts`](../../forge.config.ts)
- ADR [0003](./0003-frontiere-ipc-electron.md)
