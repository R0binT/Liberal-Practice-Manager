# Problèmes identifiés — Liberal Practice Manager

**Date :** 2026-07-11 · **Version :** 2 (revue critique)  
**Légende :** 🔴 HIGH · 🟠 MEDIUM · 🟡 LOW · **Confiance :** C = Confirmé, P = Probable, H = Hypothèse

---

## Comment lire ce document

- Sévérité **recalibrée** après challenge (v2)
- Problèmes **retirés / nuancés** de v1 documentés en fin de fichier
- Chaque 🔴 a été **re-vérifié** dans le code

---

## 1. Sécurité & données

### P-SEC-001 🔴 · C — Aucun enforcement Pro dans le main process

**Constat :** Zéro `ensureEntitled` / `CommercialFeature` dans `apps/desktop/src/main/`. Handlers `sync:*`, `calendar:*`, `doctolib:*` appelables en tier Free si session déverrouillée.

**Écart ADR :** [0008](../adr/0008-gating-commercial-free-pro.md).

**Fix cible :** Vérifier entitlement **dans le main** (idéalement via token licence signé + meta chiffrée, pas snapshot localStorage seul).

---

### P-SEC-002 🔴 · C — Clé dev / offline-dev-key utilisable en build packagé

**Constat :** `activateLicense()` accepte `VITE_OFFLINE_DEV_LICENSE_KEY` **sans** `app.isPackaged` check. `readProductionCommercialAccessSnapshot()` accepte `verificationSource: 'offline-dev-key'`.

**Fichiers :** `commercial-access.ts` L152–154, L278–287.

**Fix rapide (Phase 0.0) :** `if (app.isPackaged) reject offline-dev-key`.

---

### P-SEC-003 🟠 · C — `trustedRenderer` absent sur ~56 handlers (dont PHI)

**Constat v2 (nuancé) :** La plupart des handlers PHI utilisent déjà **`ensureUnlocked()`**. Le gap `trustedRenderer` concerne la **confiance frame/origine** (XSS → iframe), pas l'absence totale de garde session.

**Comptage :** ~26 `handleFromTrustedRenderer` vs ~56 `ipcMain.handle` (auth volontairement sans trusted quand locked).

**Priorité :** 🟠 pas 🔴 — sauf handlers destructifs (doctolib cleanup, shell).

---

### P-SEC-004 🟠 · C — `shell:showItemInFolder` chemin arbitraire

**Fichier :** `shell.ts` — pas de whitelist, pas trustedRenderer.

---

### P-SEC-005 🟡 · C — CSP prod `unsafe-inline`

**Impact réel :** Limité **si** surface XSS renderer est nulle ; sinon atténuation CSP faible. Effort fix = L (nonces Vite).

---

### P-SEC-006 🟠 · C — Surface XSS renderer résiduelle

**Constat :** `QuotesView.tsx` L753 : `dangerouslySetInnerHTML` **sans** `sanitizeRecipientTopInfoHtml` (BillingView sanitize ✅).

**Autres :** `RichTextEditor` innerHTML avec sanitization ; `renderer.tsx` innerHTML pour erreur boot.

---

### P-SEC-007 🟡 · C — Mobile DB plaintext

Documenté ADR ; risque device perdu.

---

### P-SEC-008 🟡 · C — Doctolib cleanup sans trustedRenderer

Destructif ; confirmation UI présente mais IPC non durci.

---

### P-SEC-009 🟠 · C — État licence Pro = localStorage éditable

**Constat :** `commercial-license-state` modifiable via DevTools → tier Pro côté **UI** (même si IPC pas encore gardé).

**Lié à P-SEC-001** — les deux doivent être fixés ensemble.

---

### P-DATA-001 🟠 · C — Export backup JSON en clair sur disque

**Constat v2 (correction v1) :** `data.ts` écrit `JSON.stringify(exportPayload)` **non chiffré**. La DB est chiffrée ; **le fichier exporté ne l'est pas**.

**Impact :** USB, cloud sync dossier Documents, partage accidental.

**Option produit :** export chiffré mot de passe / extension `.lpm-backup`.

---

## 2. UI / UX

### P-UX-001 🟠 · C — Vues monolithiques

BillingView 1622, SettingsView 1790, QuotesView ~936 LOC — maintenance + cognitive load.

---

### P-UX-002 🟠 · C — Parcours upgrade Pro explicitement « non branché »

**i18n :** `commercialAccess.lockedDescription` — « Upgrade flow will be connected later » (EN/FR).

Toasts EN hardcodés Settings L181–227.

---

### P-UX-003 🟠 · C — Flash locked panel (CommercialAccessOutlet)

`useEffect` redirect asynchrone → clignotement.

---

### P-UX-004 🟡 · C — Layout listes incohérent (Billing vs Patients)

---

### P-UX-005 🟡 · C — Security/Backup = wrappers Settings

---

### P-UX-006 🟡 · C — Sync UI derrière `VITE_ENABLE_BACKEND_SYNC`

---

### P-UX-007 🟠 · C — Rappels : backend sans UI

**Constat v2 :** `main.ts` tick 60s + `reminders:processDue` ; **grep renderer « reminder » → 0**. Utilisateur ne peut pas créer/éditer de règles.

**Reclassé :** de « partiel » à **gap produit majeur**.

---

## 3. Accessibilité

### P-A11Y-001 🟠 · C — Modal `disableEnforceFocus` global

### P-A11Y-002 🟡 · C — Logo `alt=""`

### P-A11Y-003 🟡 · P — ContextMenu souris-only

### P-A11Y-004 🟡 · C — Toggles CSS legacy Settings

---

## 4. i18n

### P-I18N-001 🟠 · C — Hardcoded EN Settings commercial

### P-I18N-002 🟡 · C — `en.json` backupRestore en français

### P-I18N-003 à 005 🟡 · C — Clés manquantes / accents / fallback FR

---

## 5. Architecture

### P-ARCH-001 🔴 · C — Migrations `catch {}` silencieux

**Impact :** Erreurs SQL masquées ; schema drift invisible.

**Remonté en Phase 0** (v2 plan).

---

### P-ARCH-002 🔴 · C — Mobile schéma hors shared migrations

**Confirmé :** grep `SCHEMA_MIGRATIONS` dans mobile → 0.

---

### P-ARCH-003 🟠 · C — Monolithes (LOC vérifiés)

| Fichier | LOC |
|---|---|
| database.ts | 3470 |
| mobile-sqlite-persistence.ts | 2133 |
| SettingsView.tsx | 1790 |
| BillingView.tsx | 1622 |
| doctolib.ts | 815 |

---

### P-ARCH-004 🟠 · C — Mobile PersistencePort incomplet

### P-ARCH-005 🟠 · C — Mobile use-cases manquants (GDPR, reminders, email)

### P-ARCH-006 🟡 · C — `apps/desktop/src/shared/` legacy

### P-ARCH-007 🟡 · C — Styling MUI + CSS hybride

### P-ARCH-008 🟠 · P — PersistencePort trop large

Mobile implémente interface complète avec dizaines de no-op — signal design à long terme (ports narrow).

---

## 6. Mobile

### P-MOB-001 🔴 · C — create/update invoice/quote impossible

### P-MOB-002 🔴 · C — Zéro test

### P-MOB-003 🟠 · C — GDPR UI sans use-cases

### P-MOB-004 🟠 · P — Pas Doctolib (acceptable si Pro desktop-only)

### P-MOB-005 🟡 · C — Routes dupliquées app/ vs (main)/

---

## 7. Qualité / tests

### P-QA-001 🟠 · C — Doctolib 815 LOC, 0 test

### P-QA-002 🟠 · C — Renderer quasi non testé

### P-QA-003 🟡 · C — E2E Playwright non documenté local

### P-QA-004 🟡 · C — License server : 2 tests seulement

---

## 8. Produit

### P-PROD-001 🟠 · C — Sync live non livrée

### P-PROD-002 🟠 · C — Rappels non livrés côté utilisateur (→ P-UX-007)

### P-PROD-003 🟡 · C — License server email TODO

### P-PROD-004 🟡 · P — Doc mobile sous-vendue

### P-PROD-005 🟡 · P — Gros diff Doctolib non merge — risque régression

---

## 9. DevEx

### P-DEV-001 🟡 · C — WSL bloqué pour Electron

### P-DEV-002 🟡 · C — Native modules fragiles

### P-DEV-003 🟡 · C — Installeur lourd (TinyTeX)

---

## 10. Structure & organisation (nouveau)

> Détail : [05-analyse-structure-projet.md](./05-analyse-structure-projet.md)

### P-STRUCT-001 🔴 · C — Shim `apps/desktop/src/shared` + imports relatifs

**Constat :** Re-exports purs vers `@practice-manager/shared` ; renderer **0 import** direct du package ; ~45 fichiers via `../../shared/types`.

**Impact :** Migration shared bloquée ; CONTRIBUTING non appliqué.

---

### P-STRUCT-002 🔴 · C — Routes mobile dupliquées — **Résolu 2026-07-11**

Legacy `app/billing/`, `patients/`, etc. supprimés. Canonique : `app/(main)/` + ADR 0018.

---

### P-STRUCT-003 🔴 · C — `database.ts` monolithe (3470 LOC)

**Lié à P-ARCH-003** — placement + taille ; cible `repositories/`.

---

### P-STRUCT-004 🟠 · C — Pas de `renderer/views/` (views dans `components/`)

**Constat :** CONTRIBUTING mentionne views ; dossier absent. ~15 `*View.tsx` mélangés aux modales.

---

### P-STRUCT-005 🟠 · C — Deux dossiers layout (`renderer/layout/` vs `components/layout/`)

---

### P-STRUCT-006 🟡 · C — Config Forge/Vite à la racine repo

Desktop pas self-contained dans `apps/desktop/`.

---

### P-STRUCT-007 🟠 · C — Scripts importent adapters desktop directement

`seed.ts`, `import-from-json.ts`, `wipe.ts`, etc.

---

### P-STRUCT-008 🟡 · P — 15 fichiers `composition/*-instance.ts`

Verbeux mais pas bloquant ; regroupement optionnel.

---

### P-STRUCT-009 🟡 · C — `*-client` desktop vs `*-gateway` mobile

---

### P-STRUCT-010 🟡 · C — Mobile UI volumineuse inline dans `app/**/index.tsx`

Peu d'extraction vers `src/screens/`.

---

### P-STRUCT-011 🟡 · C — i18n mobile en 4 fichiers JSON par langue

---

### P-STRUCT-012 🟡 · C — `packages/shared/dist` versionné ; `landing/` orphan ; format script desktop-only

---

### P-STRUCT-013 🟡 · C — `SecurityView` / `BackupRestoreView` wrappers (~9 LOC)

---

## 11. Matrice v2

| Catégorie | 🔴 | 🟠 | 🟡 |
|---|---|---|---|
| Sécurité & données | 2 | 5 | 3 |
| UI/UX | 0 | 4 | 3 |
| a11y | 0 | 1 | 3 |
| i18n | 0 | 1 | 4 |
| Architecture | 2 | 4 | 2 |
| Mobile | 2 | 2 | 1 |
| QA | 0 | 2 | 2 |
| Produit | 0 | 2 | 3 |
| DevEx | 0 | 0 | 3 |
| **Structure** | **3** | **4** | **6** |
| **Total** | **9** | **25** | **30** |

**Total : 64 problèmes** (+13 structure)

---

## 12. Top 15 priorités (v2 + structure)

| # | ID | Pourquoi monté/descendu |
|---|---|---|
| 1 | P-SEC-001 + P-SEC-009 | Business + ADR — **ensemble** |
| 2 | P-SEC-002 | Quick win packagé — **Phase 0.0** |
| 3 | P-ARCH-001 | Corruption data — **remonté Phase 0** |
| 4 | P-DATA-001 | Erreur v1 corrigée — risque RGPD export |
| 5 | P-SEC-006 | QuotesView XSS — **quick fix** |
| 6 | P-UX-007 | Rappels sans UI — gap produit sous-estimé v1 |
| 7 | P-ARCH-002 | Drift mobile |
| 8 | P-MOB-001 | Parité billing |
| 9 | P-UX-002 | Monétisation perçue |
| 10 | P-QA-001 | Doctolib WIP sans tests |
| 11 | P-SEC-003 | trustedRenderer — **descendu** vs v1 (ensureUnlocked existe) |
| 12 | P-STRUCT-002 | Routes mobile dupliquées — **quick delete** avant parité |
| 13 | P-STRUCT-001 | Collapse shim shared — débloque imports propres |
| 14 | P-PROD-001 | Sync — après Phase 0 |
| 15 | P-STRUCT-004 | views/ vs components/ — avant decoupage BillingView |

---

## 13. Retraits / nuancés v1

| v1 | v2 |
|---|---|
| « IPC PHI non protégé » 🔴 | Nuancé → ensureUnlocked OK ; trustedRenderer 🟠 |
| « Export chiffré » | **Retiré** → P-DATA-001 export plaintext |
| « Rappels partiels » | Split → backend 🟡, UI absente P-UX-007 🟠 |
| « ~973 clés i18n » | Corrigé → ~875 |

---

## 14. Issues non retenues (challenge négatif)

| Idée écartée | Raison |
|---|---|
| Refonte Next.js / Tauri | Hors scope ; Electron justifié (ADR 0013) |
| Supprimer localStorage licence sans alternative | Remplacer par meta chiffrée + verify main, pas supprimer sans design |
| trustedRenderer sur auth handlers | Casse unlock depuis renderer légitime |
| Tests E2E obligatoires pre-commit | Coût >> benefit ; garder CI |

| Big-bang `features/` avec logique métier | Violerait hexagone |
| Supprimer `composition/` au profit d'un DI framework | Over-engineering |
| Renommer tous les fichiers kebab-case d'un coup | Bruit diff ; incremental |

Voir [plan d'action](./03-plan-d-action.md) Phase 3 Structure.
