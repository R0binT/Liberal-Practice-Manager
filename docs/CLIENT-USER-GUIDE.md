# Liberal Practice Manager — Guide utilisateur (mise a jour UI 2026)

**Pour les praticiens et le personnel administratif**

Ce guide correspond a l'interface actuelle de l'application desktop.

| | |
| --- | --- |
| **Objectif du document** | Utilisation quotidienne de Liberal Practice Manager |
| **Public cible** | Praticien, secretaire, assistant administratif |
| **Langue de l'interface illustree** | Francais |

---

## 1. Ce que couvre l'application

Liberal Practice Manager permet de gerer:

- les **patients** (`Patients`),
- les **rendez-vous** (`Rendez-vous`),
- la **facturation** (`Facturation`),
- les **devis** (`Devis`),
- le **profil praticien et les reglages** (`Mon Profil`, `Parametres`, `Securite`),
- la **sauvegarde/import** (`Sauvegarde et Restauration`),
- la **confidentialite** (`RGPD`).

Certaines fonctionnalites restent conditionnees au plan (Free vs Pro), notamment les historiques et la synchro avancee.

---

## 2. Premiere ouverture et acces

### 2.1 Ecran de deverrouillage

![Ecran de deverrouillage](./user-guide/screenshots/ug-07-unlock-screen.png)

Au demarrage, saisissez le mot de passe de l'application.

- Utilisez un mot de passe fort et conservez-le en lieu sur.
- Sur un poste partage, gardez le verrouillage automatique actif.
- En cas d'impossibilite d'acces, suivez la procedure de support de votre fournisseur.

### 2.2 Vue generale du menu lateral

![Navigation principale et ecran Patients](./user-guide/screenshots/ug-01-main-navigation.png)

Les groupes du menu lateral sont actuellement:

- `PATIENTS & RENDEZ-VOUS`
- `FACTURES`
- `DEVIS`
- `PARAMETRES`
- `CONFIDENTIALITE`

Utilisez ces sections comme fil conducteur de votre flux quotidien.

---

## 3. Patients (`Patients`)

![Liste des patients](./user-guide/screenshots/ug-02-patients-list.png)

Cet ecran sert a rechercher, creer, modifier et supprimer des dossiers patient.

- Recherchez via la barre de recherche.
- Triez les resultats avec `Trier par`.
- Creez une fiche avec `+ Nouveau Patient`.
- Verifiez les coordonnees avant toute facturation.

Bonnes pratiques:

- Rechercher avant creation pour eviter les doublons.
- Mettre a jour les coordonnees des qu'un changement est connu.
- Garder des notes claires, factuelles et professionnelles.

---

## 4. Rendez-vous (`Rendez-vous`)

![Calendrier des rendez-vous](./user-guide/screenshots/ug-03-appointments-calendar.png)

L'ecran propose:

- un mode `Liste` et un mode `Calendrier`,
- des filtres patient/periode,
- une creation rapide via `+ Nouveau Rendez-vous`.

Les rendez-vous servent de base a la facturation. Verifiez date, duree et montant avant generation des documents.

---

## 5. Facturation (`Facturation`)

![Espace de facturation](./user-guide/screenshots/ug-04-billing.png)

Flux actuel de creation d'une facture:

1. Choisir le mode destinataire (`Depuis un patient` ou `Saisie manuelle`).
2. Selectionner le patient.
3. Choisir les rendez-vous/seances a inclure.
4. Verifier l'apercu.
5. Cliquer sur `Generer le PDF`.

Avant validation, controlez identite, periode, montants et informations de paiement.

---

## 6. Devis (`Devis`)

![Ecran Devis](./user-guide/screenshots/ug-09-quotes.png)

La creation d'un devis suit la meme logique que la facturation:

- selection du destinataire/patient,
- construction du contenu,
- verification de l'apercu,
- generation du PDF.

Utilisez des libelles explicites et des montants clairs pour limiter les erreurs.

---

## 7. Historiques et analyse (selon le plan)

### 7.1 Historique factures (`Historique Factures`)

![Historique des factures](./user-guide/screenshots/ug-13-invoice-history.png)

Permet de consulter les factures emises et leurs statuts.

### 7.2 Historique devis (`Historique Devis`)

![Historique des devis](./user-guide/screenshots/ug-12-quotes-history.png)

Permet de rouvrir et suivre les devis deja generes.

### 7.3 Revenus mensuels (`Revenus Mensuels`)

![Revenus mensuels](./user-guide/screenshots/ug-10-monthly-revenue.png)

Utile pour le suivi d'activite. Cet ecran ne remplace pas un outil comptable legal.

---

## 8. Profil praticien (`Mon Profil`)

![Profil praticien](./user-guide/screenshots/ug-05-practitioner-profile.png)

Les informations du profil sont reutilisees dans factures et devis:

- identite professionnelle,
- adresse et contacts,
- identifiants administratifs,
- signature.

Mettez ce profil a jour a chaque changement administratif.

---

## 9. Email et synchro agenda (`Email & synchro agenda`)

![Configuration email et agenda](./user-guide/screenshots/ug-11-email-config.png)

Cette section sert a:

- connecter un fournisseur email compatible,
- configurer les modeles d'email,
- preparer la synchronisation d'agenda.

En cas d'echec d'envoi, verifiez d'abord la connexion fournisseur et les parametres de securite du compte.

---

## 10. Parametres et acces commercial (`Parametres`)

![Ecran Parametres](./user-guide/screenshots/ug-06-settings.png)

Dans l'UI actuelle, cette page inclut notamment:

- l'apparence (`Mode sombre`),
- les controles d'acces commercial (preview Free/Pro),
- des champs de licence et email de facturation (selon environnement).

Ce menu est un espace de configuration produit, pas de saisie patient.

---

## 11. Securite (`Securite`)

![Ecran Securite](./user-guide/screenshots/ug-14-security.png)

Utilisez cette page pour gerer:

- le verrouillage/session,
- les options de mot de passe,
- l'integration securite du systeme si disponible.

Recommandations minimales:

- activer le verrouillage auto sur poste partage,
- proteger la session systeme d'exploitation,
- chiffrer les sauvegardes exportees.

---

## 12. Sauvegarde, import et restauration (`Sauvegarde et Restauration`)

![Sauvegarde et restauration](./user-guide/screenshots/ug-15-backup-restore.png)

L'ecran actuel propose:

- `Exporter les donnees`,
- `Importer les donnees`,
- un dossier de factures: choisir le repertoire des PDF, puis `Importer les factures manquantes` pour creer dans l'application les factures presentes dans le dossier mais absentes de l'historique,
- import Doctolib CSV (patients puis rendez-vous).

**Avertissement important :** l'export JSON actuel n'est **pas chiffre**. Le fichier contient des donnees de sante (PHI) en clair. Traitez-le comme un document sensible (USB chiffre, dossier protege, pas de cloud non securise).

Routine recommandee:

- exporter regulierement,
- stocker les sauvegardes dans un espace chiffre,
- tester periodiquement une restauration en environnement de test.

---

## 13. Confidentialite et conformite (`RGPD`)

![Espace RGPD](./user-guide/screenshots/ug-08-gdpr.png)

L'espace RGPD contient des onglets tels que:

- `Politique de confidentialite`,
- `Journal d'audit`,
- `Conservation des donnees`,
- `AIPD`,
- `Registre des traitements`.

Cet espace aide l'operationnel conformite, mais la responsabilite legale reste celle de votre structure.

---

## 14. Flux de travail quotidien conseille

Pour la plupart des cabinets:

1. Ouvrir `Patients` et verifier la fiche.
2. Saisir/mettre a jour les `Rendez-vous`.
3. Generer les documents dans `Facturation` ou `Devis`.
4. Consulter les historiques si disponibles selon plan.
5. Lancer des exports dans `Sauvegarde et Restauration`.

---

## 15. Depannage rapide

| Probleme | Action recommandee |
| --- | --- |
| Un menu est grise ou absent | Verifier le plan/licence dans `Parametres` |
| Le PDF ne correspond pas au besoin | Recontroler les donnees patient/profil puis regenerer |
| L'envoi email n'est pas disponible | Verifier la connexion dans `Email & synchro agenda` |
| L'application se verrouille trop vite | Ajuster les reglages dans `Securite` |
| Des donnees semblent manquantes | Restaurer depuis la derniere sauvegarde/export valide |

---

## 16. Controle du document

| | |
| --- | --- |
| **Produit** | Liberal Practice Manager |
| **Version du guide** | UI Refresh 2026-04 (FR) |
| **Revision conseillee** | Apres chaque mise a jour majeure de l'interface |

