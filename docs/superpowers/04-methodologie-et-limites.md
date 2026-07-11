# Méthodologie et limites de l'analyse

**Date :** 2026-07-11 (v2)

---

## Méthode

1. **Lecture statique** du monorepo (desktop main/renderer, mobile, application, shared, license-server)
2. **3 explorations parallèles** (UI/UX, sécurité, architecture/mobile) + vérification manuelle des findings « bloquants »
3. **Confrontation aux ADR** — écarts code vs décisions documentées signalés explicitement
4. **Revue critique v2** — chaque finding 🔴 re-vérifié dans le code ; suppressions / nuancages documentés

## Niveaux de confiance

| Niveau | Signification |
|---|---|
| **Confirmé** | Vérifié par grep/lecture de fichier |
| **Probable** | Inféré de patterns cohérents, non testé runtime |
| **Hypothèse** | Nécessite validation manuelle ou pentest |

## Ce que l'analyse ne couvre PAS

- Pentest / fuzz IPC / audit dynamique Electron
- Test utilisateur réel (cabinet pilote)
- Performance sous charge (10k+ patients)
- Conformité juridique RGPD/HDS (avis legal)
- Review du diff **non commité** (Doctolib WIP) — mentionné comme risque, non audité ligne par ligne
- Builds release signés en conditions réelles

## Biais connus de la v1 (corrigés en v2)

| Biais v1 | Correction v2 |
|---|---|
| « IPC PHI non protégé » | Distinction **session lock** (`ensureUnlocked`, largement présent) vs **origin trust** (`trustedRenderer`, partiel) vs **entitlements Pro** (absent main) |
| « Export chiffré » | Export = **JSON décrypté** écrit sur disque — chiffrement = DB au repos, pas le fichier exporté |
| « Rappels partiels » | Backend tick **existe** ; absence totale d'**UI** rappels = gap produit majeur |
| Comptage IPC ~70 | Comptage exact : **26** `handleFromTrustedRenderer`, **~56** `ipcMain.handle` (dont auth volontairement sans trustedRenderer quand locked) |
| Sévérité uniforme | Matrice recalibrée : certains 🟡 remontés (backup plaintext), certains 🟠 clarifiés |

## Comment challenger une entrée `P-xxx`

Pour remettre en question un problème :

1. **Reproductible ?** — steps concrets
2. **Impact utilisateur réel ?** — ou risque théorique post-XSS
3. **Déjà mitigé ailleurs ?** — ex. lockscreen avant IPC
4. **Coût fix vs benefit ?** — ex. CSP nonces = L, gain marginal si XSS existe déjà

## Processus de mise à jour

- Nouveau finding → ID dans `02-problemes-identifies.md` + ligne dans `03-plan-d-action.md`
- Finding invalidé → statut **Retiré** avec date et raison (ne pas supprimer silencieusement)
- Décision structurante → ADR dans `docs/adr/`
- Réorganisation fichiers → suivre [Phase 3](../superpowers/03-plan-d-action.md) (gates incremental)
