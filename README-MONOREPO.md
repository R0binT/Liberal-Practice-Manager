# Liberal Practice Manager - Monorepo

Structure monorepo partagée entre l'application desktop (Electron) et mobile (React Native).

## Structure

```
Liberal-practice-manager/
├── packages/
│   ├── shared/      # @practice-manager/shared - Types, schéma DB, constantes
│   └── mobile/      # @practice-manager/mobile - App React Native (Android/iOS)
├── apps/
│   └── desktop/
│       └── src/     # App Electron (desktop)
│           ├── main/        # Processus principal Electron + IPC/data services
│           ├── preload/     # Bridge sécurisé window.electronAPI
│           ├── renderer/    # Interface React (routage hash + shell dashboard MUI)
│           └── shared/      # Ré-exports vers @practice-manager/shared
├── docs/            # Guide utilisateur, docs email, architecture UI
├── scripts/         # Seed, wipe/reset, utilitaires release/build
├── package.json     # Workspace racine
└── ...
```

## Package shared

Contient les types TypeScript, le schéma SQLite, et les constantes utilisés par les deux apps.
Il inclut aussi les contrats partagés utilisés par le desktop pour les listes paginées (patients,
appointments, factures, devis, revenu mensuel).

- **Builder** : `npm run build:shared` ou `npm run build -w @practice-manager/shared`
- **Import** : `import { Patient, SCHEMA_SQL } from '@practice-manager/shared'`

## Lancer les apps

### Desktop (Electron)
```bash
npm run start        # Développement
npm run dev          # Avec reset DB
npm run package      # Build
npm run make:win     # Installer Windows
```

### Mobile (React Native / Expo)
```bash
npm run mobile           # Démarrer Expo
npm run mobile:android   # Lancer sur Android
```

Ou depuis `packages/mobile` :
```bash
cd packages/mobile
npx expo start          # Développement
npx expo run:android    # Build et lancer sur Android
```

**Prérequis Android** :
- Android Studio (avec SDK Android)
- JDK 17 (inclus avec Android Studio, ou télécharger séparément)
- Variable `JAVA_HOME` pointant vers le JDK (ex: `C:\Program Files\Android\Android Studio\jbr`)
- Émulateur ou appareil connecté

**Premier build** (génère le projet natif) :
```bash
cd packages/mobile
npx expo prebuild --platform android   # Déjà fait si android/ existe
npx expo run:android                     # Compile et installe sur l'appareil
```

Si `JAVA_HOME` n'est pas défini, ajoute-le dans les variables d'environnement système (Windows) ou dans ton profil shell.

## Synchronisation des données

La partie mobile est une base pour l'app. La synchronisation des données entre desktop et mobile (export/import, cloud, etc.) reste à implémenter selon vos besoins.
