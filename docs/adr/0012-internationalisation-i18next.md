# ADR 0012 — Internationalisation (i18next, français par défaut)

- **Statut :** Accepté
- **Date :** 2026-07-11
- **Décideurs :** Équipe Liberal Practice Manager
- **Tags :** `i18n`, `ux`, `desktop`, `mobile`

## Contexte

Les praticiens cibles sont principalement francophones (France). L'application doit supporter au minimum le français et l'anglais, avec bascule utilisateur persistante.

## Décision

### Desktop

- **Bibliothèque :** `react-i18next` + `i18next`.
- **Fichiers :** `apps/desktop/src/renderer/i18n/locales/fr.json`, `en.json`.
- **Langue par défaut :** **français** (`fallbackLng: 'fr'`).
- **Détection :** langue OS si supportée, sinon français ; override via `localStorage` (`app-language`).
- **Config :** `apps/desktop/src/renderer/i18n/config.ts`.

### Mobile

- Même principe dans `packages/mobile/src/i18n/` (fr/en).

### Règles de contenu

- Toute chaîne visible utilisateur passe par `t('…')` — pas de texte en dur dans les composants (sauf noms propres / marques).
- Clés i18n descriptives par domaine (`patients.list.title`, …).
- Les deux locales (`fr`, `en`) doivent être mises à jour dans la même PR.

## Conséquences

### Positives

- UX adaptée au marché principal.
- Anglais disponible pour utilisateurs bilingues.
- Fichiers JSON reviewables par non-développeurs.

### Négatives / dette

- Discipline de traduction à chaque feature.
- Pas de pluralisation complexe avancée documentée (à étendre si besoin).

### Règles dérivées (obligatoires)

- Nouvelle UI → clés dans `fr.json` **et** `en.json`.
- Format dates/montants : utiliser les helpers locale-aware existants (date-fns + locale).
- Emails PDF : langue du document selon contexte praticien (à cadrer par feature si multilingue).

## Alternatives considérées

| Alternative | Pourquoi écartée |
|---|---|
| Français seul | Limite marché et contributeurs |
| gettext / ICU fichiers binaires | Moins intégré à React |
| Traduction runtime cloud | Offline-first |

## Références

- [`apps/desktop/src/renderer/i18n/config.ts`](../../apps/desktop/src/renderer/i18n/config.ts)
- [`apps/desktop/src/renderer/i18n/locales/`](../../apps/desktop/src/renderer/i18n/locales/)
- [`packages/mobile/src/i18n/i18n.ts`](../../packages/mobile/src/i18n/i18n.ts)
