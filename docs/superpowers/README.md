# Superpowers — Documentation projet

Ce dossier centralise l'analyse stratégique du projet **Liberal Practice Manager**.

**Dernière revue critique :** 2026-07-11 (v2 — challenge & corrections)

## Documents

| Document | Description |
|---|---|
| [01-etat-actuel-du-projet.md](./01-etat-actuel-du-projet.md) | Snapshot de l'existant : stack, modules, maturité **avec niveau de confiance** |
| [02-problemes-identifies.md](./02-problemes-identifies.md) | Inventaire des problèmes (IDs `P-xxx`), sévérité **recalibrée** |
| [03-plan-d-action.md](./03-plan-d-action.md) | Plan priorisé **révisé** après challenge |
| [04-methodologie-et-limites.md](./04-methodologie-et-limites.md) | Comment l'analyse a été faite, ce qu'elle ne couvre pas |
| [05-analyse-structure-projet.md](./05-analyse-structure-projet.md) | Organisation fichiers/dossiers, frontières d'import, structure cible |

## Documents connexes

- [ADR](../adr/README.md) — décisions d'architecture acceptées
- [PRODUCT-EXECUTION-ROADMAP.md](../PRODUCT-EXECUTION-ROADMAP.md) — feuille de route produit 2026

## Changements v1 → v2 (revue critique)

| Correction | Détail |
|---|---|
| Export backup | **Pas chiffré** — JSON PHI en clair sur disque (erreur v1 corrigée) |
| IPC « non protégé » | Nuance : **`ensureUnlocked`** présent sur la plupart des handlers PHI ; le gap est surtout **`trustedRenderer`** + **entitlements Pro** |
| Rappels | **Plus matures** que v1 (boucle 60s main) ; gap = **aucune UI renderer** pour configurer les règles |
| i18n | ~**875** clés feuilles (pas ~973) |
| Plan Phase 0 | Ajout **0.0 quick wins** ; migrations DB remontées en Phase 0 |
| Enforcement Pro | Ne pas faire confiance au snapshot renderer — **vérifier token côté main** |
| Analyse structure | [05](./05-analyse-structure-projet.md) + **ADR 0018** |
| Phase 3.0 mobile routes | ✅ Implémenté (2026-07-11) |

## Statut

| Élément | Statut |
|---|---|
| Analyse existant | Complète v2 |
| Revue utilisateur | En attente |
| Implémentation | Non démarrée |

## Prochaine étape Superpowers

Validation de ces docs → **writing-plans** pour Phase 0.0 + 0.1.
