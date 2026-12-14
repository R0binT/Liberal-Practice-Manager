# Import depuis le bureau (déchiffrement vs JSON)

## Ce que fait le bureau

- Dans `facturation.db`, de nombreux champs texte (patients, noms sur factures/devis, notes de séances, etc.) sont **chiffrés au repos** via les helpers du module `security` (voir `apps/desktop/.../adapters/persistence/database.ts`).
- Quand vous **exportez les données** (IPC `DATA_EXPORT` / flux sauvegarde), le code appelle `exportFullSnapshot()` → `persistence.exportData()`, qui construit un `AppDataSnapshot` en passant par les `rowTo*` qui **déchiffrent** les lignes avant de les mettre dans l’objet mémoire. Le fichier JSON écrit sur disque contient donc des **valeurs en clair**.

## Ce que fait le mobile

- La base `practice-mobile.db` est **non chiffrée** au niveau des champs : c’est cohérent avec l’absence de Keytar / bootstrap desktop sur Expo.
- Le bootstrap SQLite mobile exécute `SCHEMA_SQL` + `SCHEMA_MIGRATIONS` de `@practice-manager/shared` (voir `mobile-database-schema.ts`) pour rester aligné sur le bureau tout en gardant un nom de fichier distinct.
- Le chemin supporté est : **fichier JSON = même forme que `AppDataSnapshot`** (export desktop). La méthode `MobileSqlitePersistence.importData` efface patients / factures / devis / méta concernés, réinsère les lignes en **clair**, et met à jour `sqlite_sequence` + les compteurs d’année dans `meta`.
- L’écran **Sauvegarde** (`app/backup`) enchaîne : sélection fichier → `readAsStringAsync` → `parseDesktopBackupJson` → `DataBackupUseCases.importFullSnapshot`.

## Ce qui n’est pas supporté

- Copier le fichier **`facturation.db`** brut sur le téléphone et l’ouvrir : il faudrait la **clé maître** du bureau et la **même pile crypto** côté React Native, ce qui n’est pas implémenté.

## Données restaurées sur mobile (via `importData`)

- **Patients**, **`billing_sessions`**, **praticien** (`practitioner`, ligne id = 1), **factures**, **devis**, compteurs **`invoiceCountersByYear` / `quoteCountersByYear`** dans `meta`, et séquences SQLite pour les ids auto.
- Autres blocs du JSON (audit, sync, etc.) ne sont **pas** importés dans la base mobile actuelle.

## Fichier à utiliser

Un export du type `liberal-practice-manager-export-YYYY-MM-DD.json` généré par l’application desktop après déverrouillage.
