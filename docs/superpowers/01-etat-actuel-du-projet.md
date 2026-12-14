# État actuel du projet — Liberal Practice Manager

**Date :** 2026-07-11 · **Version :** 2 (revue critique)  
**Périmètre :** monorepo complet  
**Confiance globale :** haute pour desktop core, moyenne pour mobile et diff non commité

---

## 1. Vision produit

Application de gestion de cabinet libéral (patients, RDV, facturation, devis, GDPR, email) :

- **Desktop** — client principal, offline-first, DB locale chiffrée (SQLCipher + champs)
- **Mobile** — compagnon ; import snapshot JSON manuel (pas de sync live)
- **Pro** — historiques, analytics, sync, intégrations (Doctolib, email config avancée)
- **Roadmap 2026** — sync, rappels, portail, téléconsultation, notes cliniques

---

## 2. Structure monorepo

| Package | Rôle | Maturité |
|---|---|---|
| `apps/desktop` | Electron main/preload/renderer | ★★★★☆ |
| `packages/application` | Use-cases + ports | ★★★★★ |
| `packages/shared` | Contrats + schéma | ★★★★☆ |
| `packages/mobile` | Expo | ★★☆☆☆ |
| `packages/license-server` | Licences Stripe | ★★★☆☆ |

16 ADR : [`docs/adr/`](../adr/README.md)

---

## 3. Stack technique

| Couche | Technologies |
|---|---|
| Desktop | Electron Forge + Vite ×3, React 18, MUI 7 |
| Persistance | `better-sqlite3-multiple-ciphers` / `expo-sqlite` |
| Domaine | `@practice-manager/application` (11 use-cases testés) |
| i18n | react-i18next, fr/en (~**875** clés feuilles) |
| Tests | 21 fichiers Jest ; Playwright CI ; **0** test mobile |
| PDF | LaTeX/TinyTeX + PDFKit fallback |

---

## 4. Maturité par domaine — desktop

| Domaine | État | Confiance | Notes |
|---|---|---|---|
| Patients / RDV | ✅ Mature | Confirmé | Pagination, calendrier, no-show |
| Facturation / devis | ✅ Mature | Confirmé | PDF, historique ; vues monolithiques |
| Email | ✅ Mature | Confirmé | OAuth main process |
| GDPR | ✅ Mature | Confirmé | Audit sans PII |
| Import Doctolib | 🟡 | Probable | Matching WIP ; `ensureEntitled(ADVANCED_SYNC)` main |
| Sauvegarde export | ✅ / 🟡 | Confirmé | JSON plaintext + warning ; **`.lpm-backup` chiffré** |
| Sécurité session | ✅ | Confirmé | Lockscreen, SQLCipher, keytar |
| Sécurité Pro | ✅ | Confirmé | `ensureEntitled` main + meta licence ; offline-dev rejeté en prod |
| Sync backend | 🟡 | Confirmé | Handshake v1 + meta ; flag `VITE_ENABLE_BACKEND_SYNC` ; ADR 0019 |
| Rappels | ✅ | Confirmé | Moteur + écran `/reminders` (règles 24h/2h) |
| Shell UI MUI | ✅ Récent | Confirmé | Dashboard drawer |
| Commercial | 🟡 | Confirmé | Activation + persist main ; checkout partiel |

---

## 5. Maturité — mobile

| Domaine | État | Notes |
|---|---|---|
| Patients / sessions | ✅ | Use-cases OK |
| Factures / devis write | 🟡 | UI read-only + erreurs explicites |
| Import snapshot | ✅ | Plaintext DB + warning ADR 0007 |
| GDPR / email / sync | 🟡 | Sync handshake stub mobile ; GDPR/email stubs |
| Schéma | 🟡 | Bootstrap via `SCHEMA_SQL` / `SCHEMA_MIGRATIONS` shared |
| Tests | 🟡 | Premiers tests Jest mobile |

**Verdict mobile :** démo / consultation, **pas** produit autonome.

---

## 6. Architecture — état réel

```
Renderer ──electronAPI──► IPC controllers ──► Use-cases ──► PersistencePort
                              │
                    ensureUnlocked (PHI)     ← présent ~partout
                    trustedRenderer          ← handlers invoke (destructifs/shell durcis)
                    ensureEntitled (Pro)     ← sync/calendar/doctolib/email/exports
```

### Forces (validées)

- Hexagone desktop respecté
- `ensureUnlocked()` sur patients, billing, doctolib, data, GDPR, etc.
- Types + migrations centralisés côté desktop/shared
- Use-cases 100 % couverts par tests unitaires

### Tensions (validées)

- `PersistencePort` = **god interface** (~167 lignes) — mobile souffre
- Monolithes : `database.ts` (3470), `SettingsView` (1790), `BillingView` (1622)
- État licence Pro = **localStorage renderer** — modifiable sans main process
- ADR 0008 **non aligné** avec le code sur enforcement runtime Pro

---

## 7. UI / UX desktop

| Aspect | Niveau | Commentaire |
|---|---|---|
| Navigation / shell | Bon | MUI dashboard cohérent |
| Listes patients/RDV | Bon | Pattern `FeatureListPageCard` |
| Billing / quotes | Moyen | Dense ; Billing sanitize HTML preview, **Quotes non** |
| Settings | Moyen | 1790 LOC, 3 routes → 1 composant |
| Parcours Pro | Faible | i18n admet que l'upgrade n'est pas branché |
| a11y | Partiel | Modal focus désactivé ; context menu souris |

---

## 8. Sécurité — grille honnête

| Contrôle | État | Nuance v2 |
|---|---|---|
| contextIsolation | ✅ | |
| SQLCipher + champs | ✅ | Export fichier ≠ chiffré |
| ensureUnlocked PHI | ✅ | Ne remplace pas entitlement Pro |
| trustedRenderer | 🟡 26 handlers | Auth handlers exclus volontairement |
| Enforcement Pro main | 🔴 | Gap ADR |
| CSP prod | 🟡 unsafe-inline | Compromis Vite/Electron courant |
| Licence localStorage | 🟠 | Éditable ; offline-dev-key si env bake |

---

## 9. Tests

| Zone | État |
|---|---|
| `@practice-manager/application` | ✅ 11/11 |
| Sécurité + sync desktop | ✅ |
| Doctolib import | 🔴 0 |
| Renderer components | 🔴 ~2 fichiers |
| Mobile | 🔴 0 |
| License server | 🟡 2 fichiers |

---

## 10. Travail en cours (git)

Diff non commité important : Doctolib, billing UI, persistence, layout.  
**Non audité en détail** — traiter comme zone à risque régression jusqu'à merge.

---

## 11. Roadmap vs code

| Epic | Fondations code | Livré utilisateur |
|---|---|---|
| A1 Sync | Tables, adapters desktop | ❌ Mobile transport, UX conflits |
| A2 Rappels | Schema, use-cases, tick main | ❌ UI config ; pas de KPI no-show visible |
| A3 Récurrent | ❌ | ❌ |
| B/C | ❌ | ❌ |

---

## 12. Synthèse exécutive (v2)

**Forces :** desktop riche, domaine testé, sécurité session au-dessus de la moyenne Electron santé.

**Faiblesses réelles (par ordre d'impact business) :**

1. **Monétisation non défendable** — Pro contournable (UI + IPC + localStorage)
2. **Backup export = PHI claire** — risque RGPD si fichier mal stocké
3. **Mobile non production-ready** — écriture factures absente, schéma divergent
4. **Rappels : moteur sans volant** — backend tourne, utilisateur ne configure rien
5. **UX Pro + i18n** — produit perçu « beta » sur le payant
6. **Dette monolithes + migrations silencieuses** — risque opérationnel long terme
7. **Organisation fichiers** — shim shared, routes mobile dupliquées, views/modals mélangés ([05](./05-analyse-structure-projet.md))

**Ce qui va mieux que la v1 ne le disait :** lock IPC session, rappels backend tick, couverture use-cases, **hexagone packages/ cohérent**.

**Ce qui va moins bien :** export non chiffré (erreur v1), QuotesView XSS preview vs BillingView corrigé.

---

## 14. Structure du code (synthèse)

Analyse complète : [05-analyse-structure-projet.md](./05-analyse-structure-projet.md).

| Zone | Verdict |
|---|---|
| Hexagone `packages/application` | ✅ Saine |
| IPC + composition desktop | ✅ Saine |
| `apps/desktop/src/shared` shim | 🔴 0 import direct `@practice-manager/shared` dans renderer |
| `renderer/components/` | 🟠 Mélange views + modals (pas de dossier `views/`) |
| Mobile `app/` vs `(main)/` | ✅ Routes legacy supprimées (ADR 0018) |
| Config Electron racine | 🟡 Exception à documenter ou migrer |
| `scripts/` → adapters internes | 🟠 Couplage fragile |

**Naming :** desktop `*-client.ts` vs mobile `*-gateway.ts`.

---

## 15. Hypothèses produit à valider avec le PO

| Question | Impact plan |
|---|---|
| Mobile V1 = lecture seule acceptable ? | Phase 2 scope |
| Doctolib = Pro only confirmé ? | Phase 0 entitlement |
| Export JSON doit-il être chiffré (mot de passe) ? | Nouvelle feature P-DATA-001 |
| Rappels = priorité avant sync ? | Réordonnancement Phase 4 |
| Big-bang restructuration vs incremental ? | Phase 3 Structure — voir plan |
