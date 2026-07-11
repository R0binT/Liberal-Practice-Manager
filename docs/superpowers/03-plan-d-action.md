# Plan d'action — Liberal Practice Manager

**Date :** 2026-07-11 · **Version :** 3 (+ structure)  
**Basé sur :** docs v2 + [méthodologie](./04-methodologie-et-limites.md)

---

## Changements majeurs v1 → v2

| v1 | v2 | Raison |
|---|---|---|
| Phase 0 = 2–3 sem. only | **+ Phase 0.0** (2–3 jours) quick wins | ROI immédiat sécurité |
| Migrations en Phase 2 | **Phase 0.3** | Risque data plus urgent que mobile |
| Confiance snapshot renderer | **Token licence vérifié main** | localStorage éditable (P-SEC-009) |
| trustedRenderer tout PHI 🔴 | 🟠 ciblé destructif/export | ensureUnlocked déjà présent |
| Sync avant rappels UI | **Option PO** — rappels UI peut précéder A1 | Moteur existe sans UI |

### v3 — structure (2026-07-11)

| Ajout | Détail |
|---|---|
| [05-analyse-structure-projet.md](./05-analyse-structure-projet.md) | 13 problèmes `P-STRUCT-*` |
| Phase 3 détaillée | 3.0–3.8 incremental reorg |
| Phase 3.0 early | Delete routes mobile dupliquées — **après 0.0** |

---

## Vue d'ensemble

```
Phase 0.0 ─ Quick wins sécurité (2–3 j)     ← packagé, XSS Quotes, migrations log
Phase 0   ─ Enforcement Pro main (2 sem.)
Phase 1   ─ UX Pro + i18n (2 sem.)
Phase 1b  ─ Rappels UI MVP (2 sem.)          ← NOUVEAU : moteur déjà là
Phase 2   ─ Mobile fondations (3–4 sem.)
Phase 3   ─ Dette + structure (continu, 20 %)
Phase 4   ─ Sync A1 puis A3 (roadmap)
Phase 5   ─ B/C long terme
```

**Phase 3 détaillée :** decoupage monolithes **+ réorganisation fichiers** (voir § Phase 3 Structure).

---

## Phase 0.0 — Quick wins (2–3 jours)

**Objectif :** Réduire risques **sans** redesign ; livrable avant tout epic.

| ID | Action | Effort | DoD |
|---|---|---|---|
| P-SEC-002 | Rejeter `offline-dev-key` + `activateLicense` dev key si `app.isPackaged` | S | Test unitaire |
| P-SEC-006 | QuotesView : même sanitization preview que BillingView | S | Pas de raw HTML |
| P-ARCH-001 | Migrations : log warn + rethrow sauf duplicate column/sqlite error connu | S | Test migration fail visible |
| P-I18N-002 | Fix `en.json` backupRestore | S | 1 PR |
| P-DATA-001 | **Doc utilisateur** : avertissement export = fichier sensible non chiffré | S | Guide + dialog export |

**Gate 0.0 :** `npm run check:all` + smoke export/import manuel.

---

## Phase 0 — Enforcement Pro & IPC (2 semaines)

### 0.1 Modèle cible ( challengé )

**Ne pas faire :** lire `CommercialAccessSnapshot` depuis localStorage côté main tel quel.

**Faire :**

1. À l'activation, main persiste **token licence** (+ tier, expiry) dans **meta chiffrée** (DB)
2. Helper `ensureEntitled(featureKey)` :
   - lit meta via persistence (session unlocked)
   - vérifie tier + feature
   - optionnel : re-verify serveur si online & stale > grace
3. Controllers Pro : sync, calendar, doctolib, email config, exports avancés → `ensureEntitled` en tête

| ID | Livrable |
|---|---|
| P-SEC-001, P-SEC-009 | ADR 0017 + implémentation |
| P-SEC-003 | trustedRenderer sur : doctolib cleanup, shell, data (déjà partiel) |
| P-SEC-004, P-SEC-008 | shell whitelist + doctolib hardening |

### 0.2 CSP / XSS (parallèle si bandwidth)

| ID | Action | Effort |
|---|---|---|
| P-SEC-005 | Spike nonces Vite prod | L |
| P-SEC-006 | Grep CI `dangerouslySetInnerHTML` sans sanitize → fail | S |

**Gate Phase 0 :** test IPC sync en Free → 403 ; security-review readonly ; ADR 0008 aligné.

---

## Phase 1 — UX Pro & polish (2 semaines)

| ID | Action |
|---|---|
| P-UX-002 | Upgrade end-to-end : copy i18n, checkout, activation, refresh meta |
| P-UX-003 | Redirect sync outlet (loader ou `Navigate` conditionnel sans flash) |
| P-I18N-001 à 005 | Pass i18n commercial |
| P-UX-004, P-UX-005 | Cohérence listes + simplification nav Settings |

**Gate :** parcours Free→Pro manuel ; plus de string « upgrade later ».

---

## Phase 1b — Rappels UI MVP (2 semaines) — **nouveau**

**Justification v2 :** backend tick 60s existe ; coût marginal pour débloquer valeur Epic A2.

| Livrable |
|---|
| Écran Settings ou RDV : liste règles, activer/désactiver, offset |
| IPC CRUD règles (use-cases existants) |
| Log envois lisible (table `reminder_delivery_log`) |
| Doc utilisateur |

**IDs :** P-UX-007, P-PROD-002 (partiel)

**Gate :** créer règle T-24h → email test sur RDV fixture.

*Alternative PO :* reporter Phase 1b après A1 sync — documenter la décision.

---

## Phase 2 — Mobile fondations (3–4 semaines)

| ID | Action |
|---|---|
| P-ARCH-002 | Mobile → `SCHEMA_SQL` + `SCHEMA_MIGRATIONS` |
| P-MOB-001 | create/update invoice + quote |
| P-MOB-002 | Jest smoke (≥ 15 tests persistence) |
| P-MOB-003 | GDPR use-cases |
| P-MOB-005 | Cleanup routes |
| P-SEC-007 | ADR amend + audit minimal |

**Gate :** round-trip snapshot desktop → edit invoice mobile → export.

**Hors scope Phase 2 (sauf décision PO) :** SQLCipher mobile, Doctolib mobile.

---

## Phase 3 — Dette & structure (continu, ~20 % capacity)

**Objectif :** Maintenabilité + hygiène repo **sans big-bang**. Détail structure : [05](./05-analyse-structure-projet.md).

### 3.0 Structure quick wins (1 semaine) — **partiellement fait**

| ID | Action | Effort | Statut |
|---|---|---|---|
| P-STRUCT-002 | Supprimer routes legacy mobile | S | ✅ 2026-07-11 |
| P-STRUCT-013 | Fusionner Security/Backup → onglets Settings | M | À faire |
| P-STRUCT-012 | `shared/dist` hors git ; documenter `landing/` | S | À faire |
| P-STRUCT-009 | Convention `*-gateway` (ADR 0018) | S | ✅ ADR 0018 |

**Gate :** navigation mobile smoke ; une seule route par feature.

### 3.1 Collapse shim `apps/desktop/src/shared` (1–2 sem.)

| ID | Action |
|---|---|
| P-STRUCT-001 | `ViewName` desktop → `renderer/routing/view-name.ts` |
| P-STRUCT-001 | Codemod → `@practice-manager/shared` ; ESLint `no-restricted-imports` |
| P-STRUCT-001 | Supprimer shim ; fix preload |
| P-STRUCT-007 | `scripts/lib/db-open.ts` — scripts sans import adapters |

### 3.2 Renderer `views/` + `shell/` (2 sem., **avant** decoupage Billing)

| ID | Action |
|---|---|
| P-STRUCT-004 | `renderer/views/` pour `*View.tsx` |
| P-STRUCT-005 | `layout/` → `shell/` ; `components/layout/` → `components/feature-layout/` |

### 3.3 Persistance repositories (3–4 sem.)

| ID | Action |
|---|---|
| P-STRUCT-003 | Extraire `adapters/persistence/repositories/*.ts` |
| P-ARCH-003 | `database.ts` < 400 LOC (connexion + migrations) |

### 3.4 Mobile structure (2 sem., post Phase 2)

| ID | Action |
|---|---|
| P-STRUCT-010 | `src/screens/` — routes minces |
| P-STRUCT-011 | Fusion i18n mobile (2 JSON/langue) |

### 3.5 Monorepo config (optionnel, L)

| ID | Action |
|---|---|
| P-STRUCT-006 | Spike déplacer Forge/Vite sous `apps/desktop/` |
| P-STRUCT-012 | `format`/`lint` sur tout `packages/` |

### 3.6 Découpage UI & Doctolib

1. `doctolib.ts` + tests (P-QA-001) si merge WIP
2. `BillingView` / `SettingsView` slices (**après 3.2**)

### 3.7 Tests & DevEx

P-QA-001–003, P-MOB-002, P-DEV-001–002 (inchangé).

### P-DATA-001 suite (option)

Export chiffré mot de passe — spec si PO valide.

---

## Phase 4 — Roadmap A

| Epic | Durée | Prérequis |
|---|---|---|
| **A1 Sync** | 8 sem. | Phase 0 + 2.1 schema |
| **A3 Récurrent** | 6 sem. | Après A1 ou parallèle partiel |
| **A2 Rappels complet** | +2 sem. | Phase 1b fait → KPI no-show, idempotency UI |

**Challengé :** A1 avant B/C ; pas de portail avant sync stable.

---

## Phase 5 — B/C (2026+)

Inchangé — voir roadmap.

---

## Registre des risques

| Risque | Prob. | Impact | Mitigation |
|---|---|---|---|
| Merge Doctolib casse prod | M | H | P-QA-001 avant merge ; feature flag |
| Fix Pro casse Free users | L | H | Tests entitlement ; default FREE |
| Mobile schema migration casse imports | M | M | Version field snapshot |
| CSP nonces casse HMR dev | M | L | CSP prod only |
| Scope creep Phase 2 | H | M | Parité read+write billing only |
| Restructuration big-bang | M | H | Phase 3 incremental gates |
| Codemod shared casse preload | L | M | PR dédiée + tsc strict |

---

## Ordre 1 dev (v3)

1. **Phase 0.0**
2. **Phase 0** enforcement
3. **Phase 3.0** — routes mobile dupliquées (**faible risque, ROI immédiat**)
4. **Phase 1** commercial UX
5. **Phase 3.1** — collapse shim shared
6. **Doctolib tests** si merge imminent
7. **Phase 2** mobile
8. **Phase 3.2** views/shell → **puis** decoupage Billing
9. **Phase 1b** rappels *ou* suite mobile — choix PO
10. **Phase 4** sync
11. **Phase 3.3** repositories
12. Reste

---

## Métriques v2

| Métrique | Cible | Mesure |
|---|---|---|
| IPC Pro bypass Free | 0 | Test automatisé main |
| Export sans avertissement | 0 | Dialog + doc |
| QuotesView unsanitized HTML | 0 | grep CI |
| Migration fail silent | 0 | Log + test |
| UI reminder rules | ≥ 1 écran | Manual |
| Problèmes 🔴 | 0 post Phase 0–2 | Tracker P-xxx |
| Imports `apps/desktop/src/shared` | 0 post Phase 3.1 | grep CI |
| Routes mobile dupliquées | 0 post Phase 3.0 | arborescence `app/` |

---

## Décisions PO requises (bloquantes)

1. **Export chiffré** — obligatoire V1 ou doc+avertissement suffit ?
2. **Phase 1b vs Phase 2** — rappels UI ou mobile d'abord ?
3. **Mobile write billing** — V1 mobile ou post-sync ?
4. **Merge Doctolib** — date cible ?
5. **Phase 3.0** — supprimer routes mobile legacy maintenant (recommandé) ou après Phase 2 ?

---

## Prochaines actions

1. Valider ce plan v2
2. ADR 0017 — enforcement commercial main (meta chiffrée + ensureEntitled)
3. Spec `docs/superpowers/specs/2026-07-11-commercial-enforcement-design.md`
4. Implémenter **Phase 0.0** (quick wins)
5. **writing-plans** pour Phase 0.1

---

## Auto-critique du plan v1 (transparence)

| Faiblesse plan v1 | Correction v2 |
|---|---|
| Sous-estimait rappels (backend ready) | Phase 1b |
| Sur-estimait urgence trustedRenderer global | Ciblé + Phase 0.2 |
| Migrations trop tard | Phase 0.0 |
| « Snapshot au main via IPC » naïf | Token meta chiffrée |
| Estimations Gantt optimistes | Registre risques + gates |
