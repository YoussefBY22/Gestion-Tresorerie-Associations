<div align="center">

# 💸 Gestion de la trésorerie des associations

**Une application de trésorerie pensée pour le droit tunisien des associations : budget, journal, factures, reçus, registres légaux et déclaration fiscale mensuelle, avec la pièce justificative attachée à chaque écriture.**

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/700%2B_tests-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![CI](https://img.shields.io/github/actions/workflow/status/YoussefBY22/Gestion-Tresorerie-Associations/ci.yml?branch=main&style=for-the-badge&label=CI)
![Licence](https://img.shields.io/badge/Licence-Tous_droits_r%C3%A9serv%C3%A9s-lightgrey?style=for-the-badge)

<img src="docs/captures/01-vue-ensemble.png" alt="Vue d'ensemble : solde de trésorerie, courbe, factures à encaisser, budget des charges" width="900">

</div>

---

## ⚖️ Conçue pour le cadre légal tunisien

Une association tunisienne ne tient pas ses comptes comme une entreprise : elle répond au **décret-loi n° 2011-88 du 24 septembre 2011 portant organisation des associations**, à la fiscalité tunisienne (TVA, timbre fiscal, retenue à la source) et aux obligations de transparence sur l'origine de ses fonds. L'application encode ces règles **dans le code**, avec des tests, plutôt que dans la tête du trésorier.

| Exigence | Ce que fait l'application |
|---|---|
| **Registre des dons** (décret-loi 2011-88) | Chaque don est typé : **numéraire ou en nature**, **origine publique ou privée**, **provenance nationale ou étrangère**. Le CIN du donateur est exigé pour un don en numéraire et signalé s'il manque. Les pièces attendues (reçu du donateur, convention de don, courrier d'engagement) se déposent sur la fiche. |
| **Reçus** pour cotisations, dons et encaissements | **Numérotation continue, sans trou**, avec les mentions exigées par le décret-loi 2011-88. Familles de reçus paramétrables, modèles éditables. |
| **Plafond des paiements en espèces** | Un règlement ou un encaissement de plus de **500 DT** en espèces est signalé : au-delà, le décret-loi impose le chèque ou le virement. |
| **Six registres légaux** | Clients, créances, **cotisations**, **dons**, fournisseurs (matricule fiscal vérifié avant tout engagement), chèques et dettes. |
| **Déclaration mensuelle** | **TVA collectée et déductible**, crédit reporté d'un mois sur l'autre, **timbres fiscaux** encaissés et **retenue à la source** opérée, le tout liquidé dans l'ordre des mois. Un mois sans activité se déclare en déclaration néant. |
| **Retenue à la source** | Taux par type de prestataire (honoraires au régime réel ou forfaitaire, loyers d'immeubles, marchés, location d'hôtel), seuil de **1 000 DT**, **certificat de retenue** à remettre au prestataire. |
| **Facturation** | TVA à **19 %**, **timbre fiscal de 1 DT**, numérotation continue par exercice, échéance, et **avoirs** : une facture émise ne se modifie pas, elle se corrige par un avoir. |
| **Traçabilité et sérieux comptable** | Journal d'activité horodaté et nommé, corbeille restaurable 30 jours (rien n'est supprimé sèchement), budget voté **verrouillé après l'assemblée générale** et corrigé par demande tracée, conservation des preuves de dépôt. |

> Les taux et seuils fiscaux sont corrects au moment de l'écriture et **paramétrables** : ce sont des valeurs de droit, à vérifier à chaque loi de finances. L'application est une aide à la tenue des comptes et ne remplace pas un expert-comptable.

## 🌟 Points forts

- **Un assistant qui fait le travail, sans IA générative** : à l'écrit ou à la voix, en français ou en anglais. On lui pose une question (« combien à verser pour la déclaration de décembre ? », « qui ne nous a pas payé ? ») et il répond à partir des comptes ; on lui demande une saisie (« encaisse la facture F-007 », « on a payé 12 DT de taxi », « relance Medina », « fais le rapport d'octobre à décembre ») et il la prépare, à confirmer d'un clic.
- **Déclaration fiscale mensuelle juste au millime** : TVA collectée et déductible (factures reçues et agios), crédit reporté, timbres, retenues à la source, salaires et FOPROLOS, prorata d'un assujetti partiel. Règles vérifiées par des tests, dont l'exercice de la formation de la Confédération tunisienne des junior-entreprises.
- **Relevé bancaire en PDF ou en photo** : les relevés tunisiens (BIAT, STB, Amen…) sont lus sur l'appareil, rapprochés des opérations, et un contrôle « solde initial + opérations = solde final » signale toute ligne mal lue.
- **Pièces scannées et factures lues par photo** : le reçu photographié est redressé et joint en PDF ; la facture fournisseur est lue par OCR (total recoupé avec le montant en toutes lettres) et préremplit la déclaration.
- **Rapports financiers avec graphiques** : sur un mois ou une période choisie, réalisé contre prévu, dépassements en rouge, export Word modifiable.
- **Registres légaux du décret-loi 2011-88** : clients, créances, cotisations, fournisseurs, chèques et dettes, aides, dons, donations et legs, reçus numérotés sans trou.
- **Veille juridique** : les textes qui s'appliquent à l'association (déduits de son matricule fiscal) et les nouveautés repérées dans la presse, signalées dans les notifications.
- **Pensée pour le téléphone** : installable sur l'écran d'accueil, mise en page vérifiée de 320 à 1440 px, visite guidée de chaque page, aide « ? » sur chaque notion.
- **Éditeur de documents** : factures, reçus, devis et bons de commande se posent à la souris, avec champs préremplis ; import de modèles `.xlsx`, `.pptx` ou `.docx`.
- **Sécurité et qualité** : rôles administrateur, trésorier et lecteur, essais de connexion limités, en-têtes de sécurité, branche principale protégée, CI (types, lint, tests, build), CodeQL et Dependabot ([l'audit](docs/audit-securite.md)).

## 🖼️ Captures

**L'assistant** : il répond à partir des comptes et prépare les saisies, à confirmer d'un clic.

![Assistant](docs/captures/02-assistant.png)

**Déclaration mensuelle** : liquidation de la TVA, timbres, retenues, salaires ; le total à verser se recalcule à chaque saisie.

![Déclaration mensuelle](docs/captures/03-declaration.png)

**Relevé bancaire importé** : lu sur l'appareil, rapproché des opérations, soldes vérifiés.

![Relevé bancaire](docs/captures/07-releve-bancaire.png)

<table>
  <tr>
    <td width="50%"><b>Budget prévisionnel</b>, mois par mois<br><img src="docs/captures/04-budget.png"></td>
    <td width="50%"><b>Factures</b>, relances et envoi du PDF<br><img src="docs/captures/05-factures.png"></td>
  </tr>
  <tr>
    <td><b>Opérations</b> et pièces justificatives<br><img src="docs/captures/06-operations.png"></td>
    <td><b>Statistiques</b> : d'où vient l'argent, où il va<br><img src="docs/captures/09-statistiques.png"></td>
  </tr>
  <tr>
    <td><b>Registres légaux</b> (décret-loi 2011-88)<br><img src="docs/captures/08-registres.png"></td>
    <td><b>Veille juridique</b><br><img src="docs/captures/10-veille.png"></td>
  </tr>
  <tr>
    <td><b>Rapport financier PDF</b> avec graphiques<br><img src="docs/captures/12-rapport-pdf.png"></td>
    <td><b>Sur téléphone</b><br><img src="docs/captures/11-telephone.png" width="260"></td>
  </tr>
</table>

<p align="center"><img src="docs/captures/00-connexion.png" alt="Écran de connexion" width="640"></p>

*Données de démonstration fictives (association, clients, donateurs et montants inventés).*

## 🧭 Sommaire technique

1. [D'où vient ce projet](#doù-vient-ce-projet)
2. [Ce que fait l'application](#ce-que-fait-lapplication)
3. [Mise en route](#mise-en-route)
4. [Où sont stockées les données](#où-sont-stockées-les-données)
5. [Comptes et rôles](#comptes-et-rôles)
6. [Architecture](#architecture)
7. [Scripts](#scripts)
8. [Couleurs](#couleurs)
9. [Diagrammes](#diagrammes)
10. [Conventions de développement](#conventions-de-développement)
11. [Ce qui reste à faire](#ce-qui-reste-à-faire)

L'application tourne **sur un poste** comme **en ligne** : c'est la même application, seule la ligne de connexion à la base change.

---

## D'où vient ce projet

Créé à la suite de mon parcours en tant que président fondateur d'une association, après avoir assuré la trésorerie durant les premiers mois suivant sa création et consacré plus d'un an à l'étude de la fiscalité et du cadre juridique régissant les associations.

Ce projet a été conçu dans le but d'être mis gratuitement à la disposition des associations tunisiennes. Il est toujours en cours de développement et n'a pas encore été testé dans son intégralité.

La licence restera en attente jusqu'à la finalisation complète du projet.

---

## Ce que fait l'application

### Prévoir

- **Budget prévisionnel** par exercice, en sections (recettes, dépenses de fonctionnement, investissements), avec ventilation mensuelle.
- **Verrouillage après l'assemblée générale d'ouverture** : un budget voté ne se modifie plus librement ; il se corrige par une demande tracée.
- **Suivi réel contre prévu**, poste par poste.

### Enregistrer

- **Journal des opérations** : encaissements et décaissements, par compte (caisse / banque), avec mode de paiement et pièce justificative.
- **Caisse et banque** : soldes séparés, mouvements internes (retraits, versements), rapprochement avec le relevé bancaire — le relevé fait foi dès qu'il y en a un.
- **Seuil de trésorerie minimal** et alerte quand on passe dessous.

### Facturer et encaisser

- **Affaires** : un client, un projet, un montant convenu. Créés en un geste depuis la trésorerie ; le client entre au registre du même mouvement.
- **Factures** : numérotation continue par exercice, TVA, timbre fiscal, échéance, reste à facturer calculé depuis le montant convenu.
- **Avoirs** : une facture émise ne se modifie pas, elle se corrige par un avoir ; les deux pièces restent au registre.
- **Bons de commande** et engagement budgétaire.

### Justifier

- **Pièce photographiée dès la saisie** d'une opération ; la feuille de caisse mène directement à chaque pièce.
- **Reçus** pour les encaissements, les cotisations et les dons, numérotés sans trou, avec les mentions exigées par le décret-loi 2011-88.
- **Familles de reçus** paramétrables, modèles de documents éditables.
- **Moteur de documents** : gabarits et canevas, import de modèles existants (XLSX, DOCX, PPTX), charte graphique, PDF avec police embarquée.

### Tenir les registres

Clients et créances, cotisations, dons, fournisseurs, chèques et dettes, inventaire et amortissements.

### Déclarer

- **Déclaration mensuelle** : TVA collectée et déductible, retenues à la source, timbre fiscal.
- **Certificats de retenue à la source**.
- **Calendrier des obligations fiscales**, avec rappels.

### Et, en toile de fond

- **Corbeille** : rien n'est supprimé sèchement, tout est restaurable 30 jours.
- **Journal d'activité** : chaque écriture nommée et horodatée.
- **Mode clair et mode sombre**, au choix ou selon le système.

---

## Mise en route

Il faut **Node.js 20 ou plus**. Rien d'autre à installer.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Ouvrez `.env.local` et renseignez :

- `MONGODB_URI` — voir [Où sont stockées les données](#où-sont-stockées-les-données) ;
- `AUTH_SECRET` — générez-le avec `npx auth secret` ;
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NOM`, `SEED_ADMIN_PASSWORD` — le premier
  compte (mot de passe d'au moins 12 caractères, à changer à la première
  connexion).

Démarrez la base, si vous l'avez choisie locale — **laissez cette fenêtre
ouverte** :

```bash
npm run base:locale
```

Créez l'exercice et le premier compte :

```bash
npm run seed
```

Lancez l'application :

```bash
npm run dev
```

Puis ouvrez http://localhost:3000 et connectez-vous avec l'adresse et le mot
de passe du `.env.local`.

> **Rien à l'écran ?** `npm run etat` dit si la base répond et ce qu'elle
> contient. L'écran de connexion affiche lui aussi un avertissement explicite
> quand la base est injoignable, plutôt qu'un « identifiants invalides »
> trompeur.

---

## Où sont stockées les données

Une seule ligne décide : `MONGODB_URI` dans `.env.local`. Trois façons de
l'obtenir.

### A. En local, sans rien installer

```bash
npm run base:locale
```

Télécharge une fois un vrai serveur MongoDB (~100 Mo), puis le démarre. Les
données sont écrites dans `.donnees/mongo`, à la racine du projet, et **ne
quittent jamais le poste**. Arrêter le script n'efface rien.

```
MONGODB_URI="mongodb://127.0.0.1:27018/tresorerie"
```

### B. En local, avec Docker

```bash
docker compose up -d
```

```
MONGODB_URI="mongodb://127.0.0.1:27017/tresorerie"
```

Les données vivent dans le volume `donnees-mongo`. `docker compose down` ne
les supprime pas ; `down -v`, si.

### C. En ligne

MongoDB Atlas, offre gratuite M0 : *Cluster → Connect → Drivers*, puis copiez
la chaîne de connexion.

```
MONGODB_URI="mongodb+srv://<user>:<mot-de-passe>@<cluster>.mongodb.net/tresorerie?retryWrites=true&w=majority"
```

C'est l'option à choisir si plusieurs personnes tiennent les comptes depuis
des postes différents, ou pour que les sauvegardes soient gérées sans vous.

### Passer de l'un à l'autre

Changer `MONGODB_URI` **ne déplace pas les données** : l'application se
connecte simplement ailleurs, et trouve une base vide. Pour emporter
l'existant, exportez puis réimportez :

```bash
mongodump --uri="<ancienne-uri>" --out=sauvegarde
```

```bash
mongorestore --uri="<nouvelle-uri>" sauvegarde/tresorerie
```

C'est aussi la commande à retenir pour **sauvegarder** : une comptabilité sans
sauvegarde est une comptabilité qu'on peut perdre.

---

## Comptes et rôles

L'authentification se fait par **e-mail et mot de passe**, stockés hachés
(bcrypt). Aucun fournisseur externe : l'application doit rester disponible le
soir d'une assemblée générale.

| Rôle | Ce qu'il peut faire |
| --- | --- |
| **Administrateur** | Tout, plus la gestion des comptes et le paramétrage. |
| **Trésorier** | Tient les comptes : écritures, pièces, registres, déclarations. |
| **Lecteur** | Consulte sans rien modifier — président, commissaire aux comptes, vérificateur. |

Trois garde-fous :

- un compte n'est **jamais supprimé**, seulement désactivé — le journal doit
  continuer de nommer l'auteur d'une écriture après un départ ;
- on ne peut **pas se désactiver soi-même**, ni se retirer son propre rôle
  d'administrateur : l'application se retrouverait sans personne pour
  l'administrer ;
- le **mot de passe n'est jamais lu**, seulement remplacé, et n'apparaît dans
  aucun journal.

Les comptes se gèrent dans **Administration › Comptes**. Chacun change son
mot de passe dans **Mon compte** (clic sur son nom, en bas de la barre
latérale) — à faire dès la remise du compte.

**Mot de passe oublié, sans service extérieur.** Pas d'e-mail de
réinitialisation : depuis Mon compte, chacun génère **dix codes de secours**
à usage unique, à garder hors de l'application. « Mot de passe oublié ? » sur
l'écran de connexion en consomme un. Sans code, un administrateur redéfinit le
mot de passe, et en dernier recours, sur le poste qui héberge l'application :
`npm run mot-de-passe -- adresse@exemple.org`.

---

## Architecture

Application **Next.js 16** (App Router), TypeScript, Tailwind v4, MongoDB via
Mongoose. Architecture en trois couches logiques, déploiement monolithique.

```
src/
  app/              écrans (App Router) et routes d'API
    (app)/          l'application authentifiée
    login/          écran de connexion
  modules/
    base/models/    socle : exercice, compte, membre, client, projet, cotisation
    core/           droits, journal, corbeille, paramétrage, navigation, thème
    documents/      moteur de documents : catalogue, modèles, rendu, PDF
    tresorerie/     tout le métier comptable
  components/ui/    briques d'interface partagées
  lib/              connexion base, gardes d'autorisation, utilitaires
tests/
  contrats/         contrats des modèles, des documents, frontière client
  securite/         balayage statique des gardes de permission
scripts/            amorçage, base locale, diagnostic, diagrammes
```

Dans chaque module :

| Dossier | Rôle |
| --- | --- |
| `models/` | Un fichier par modèle Mongoose, jamais plusieurs dans `index.ts`. |
| `services/` | **Logique pure et testée** : calculs, règles, formats. Aucune I/O. |
| `actions/` | Server Actions : garde de permission, validation Zod, écriture, journal. |
| `components/` | Composants client propres au module. |

La règle qui tient le reste : **le calcul est dans `services/`, pas dans
l'action ni dans l'écran.** C'est ce qui permet de le tester sans base de
données — les 602 tests tournent en quelques secondes, sans MongoDB.

### Droits d'accès

Matrice définie **en code** (`src/modules/core/rbac.ts`), versionnée et hors
de portée d'une modification accidentelle en production. Les comptes reçoivent
des rôles ; les permissions d'un rôle ne changent qu'à cet endroit.

Un test de sécurité balaie toutes les Server Actions du dépôt et échoue si
l'une d'elles n'appelle pas de garde — avec une liste d'exceptions qui doivent
chacune porter leur justification écrite.

---

## Scripts

| Commande | Ce qu'elle fait |
| --- | --- |
| `npm run dev` | Serveur de développement sur le port 3000. |
| `npm run build` | Build de production. |
| `npm start` | Sert le build de production. |
| `npm run base:locale` | Démarre MongoDB sur ce poste (option A). |
| `npm run seed` | Crée l'exercice en cours et le premier compte. |
| `npm run etat` | Diagnostic : la base répond-elle, que contient-elle. |
| `npm run compte:test` | Crée (ou retire avec `-- --supprimer`) un compte de test. |
| `npm run mot-de-passe -- <e-mail>` | Redéfinit un mot de passe (provisoire, affiché une fois). |
| `npm run demo` | Remplit un exercice de démonstration (`-- --supprimer` pour le retirer). |
| `npm run typecheck` | Vérification des types. |
| `npm run lint` | ESLint. |
| `npm test` | Toute la suite de tests. |
| `npm run test:unit` | Tests unitaires des services. |
| `npm run test:contrats` | Contrats des modèles, des documents et de la frontière client. |
| `npm run test:securite` | Gardes de permission des Server Actions. |
| `npm run verif` | Types, lint et tests d'affilée — à lancer avant de livrer. |
| `npm run verif:cibles <fichiers>` | Vérification des types sur quelques fichiers, en cours de frappe. |

---

## Couleurs

Les couleurs se règlent dans **Administration › Paramétrage › Apparence** :
cinq palettes toutes faites, ou « Personnaliser » — couleur **principale**
(boutons, liens, courbes, documents émis) et **secondaire** (barre latérale),
au sélecteur, en hexadécimal ou en RVB. Un aperçu et des alertes signalent les
combinaisons illisibles ; le texte de la barre passe seul en clair ou en
sombre. « Réinitialiser l'apparence » remet tout d'origine, fond de l'écran de
connexion compris (cinq décors animés au choix).

Sans rien saisir, l'application sort en **bleu d'encre** (`#2c4a7c`) — neutre,
et assez éloigné du vert « encaissé », de l'ambre « à surveiller » et du rouge
« en retard » pour ne jamais se confondre avec un état de la comptabilité. Ces
trois couleurs-là ne changent jamais : elles disent un fait comptable, pas une
marque.

Pour changer le **défaut** livré plutôt que le réglage d'une installation :
`COULEUR_PRIMAIRE_DEFAUT` dans `src/modules/core/apparence.ts` et
`--primary-base` dans `src/app/globals.css`. Les deux doivent rester
identiques — `tests/contrats/couleurs.test.ts` échoue sinon.

---

## Diagrammes

`docs/diagrammes/Tresorerie.drawio` — 9 pages, à ouvrir sur
[app.diagrams.net](https://app.diagrams.net) ou dans l'extension draw.io :
diagrammes de classes (vue d'ensemble puis un par module) et cas
d'utilisation par rôle.

Ils ne sont **pas dessinés à la main** : ils sont extraits du code par les
trois scripts de `scripts/diagrammes/`. Après toute évolution d'un schéma,
régénérez-les — un diagramme faux est pire qu'un diagramme absent.

---

## Conventions de développement

Elles ne sont pas décoratives : chacune vient d'un problème rencontré.

1. **Le calcul vit dans `services/`**, en fonctions pures, et il est testé.
2. **Un refus se rend, il ne se jette pas.** Les actions d'écriture renvoient
   `{ ok, message }` ; un refus métier (« cet exercice existe déjà ») est une
   information pour la personne qui saisit, pas une page d'erreur.
3. **Toute écriture est journalisée**, avec son auteur et ce qui a changé.
4. **Rien n'est supprimé sèchement** : tout passe par la corbeille, restaurable
   30 jours, et la restauration repasse par les mêmes règles que l'écriture.
5. **Chaque entité porte son exercice** (`mandat`), directement ou par son
   parent — sinon elle réapparaît dans les écrans de l'exercice suivant. Un
   test de contrat le vérifie, exceptions justifiées à l'appui.
6. **Chaque modèle nomme sa collection** explicitement : sans cela, renommer
   un modèle déplacerait silencieusement les données.
7. **Le mois de bascule d'exercice est écrit une seule fois**
   (`MOIS_DEBUT_EXERCICE` dans `core/services/mandat.ts`). Une association qui
   suit l'année civile change ce seul chiffre.
8. **Aucune couleur de marque en dur.** Tout passe par les tokens de
   `globals.css`, qui dérivent de `--primary-base`. Un `#rrggbb` écrit dans
   un composant est une couleur que la structure ne pourra pas changer.
9. **Aucun secret dans le dépôt.** Les scripts lisent l'environnement et
   refusent de démarrer sans, plutôt que de retomber sur une valeur par défaut.

---

## Ce qui reste à faire

- **Version bureau.** L'application est prévue pour être empaquetée ensuite en
  application de bureau ; rien dans le code ne s'y oppose — elle tourne déjà
  entièrement en local, base comprise.
- **Sauvegarde intégrée.** Aujourd'hui `mongodump` à la main ; un bouton
  « exporter la comptabilité » serait plus sûr pour qui ne vit pas dans un
  terminal.
- **Clôture d'exercice.** L'application sait ouvrir et archiver un exercice ;
  le report automatique des soldes d'un exercice sur le suivant reste à
  écrire.
- **Intégration de la plateforme TEJ** (retenue à la source) : exporter les
  retenues du mois au format attendu, à cadrer avec la documentation officielle.
- **Facture électronique (TTN « El Fatoora »)** : obligatoire depuis 2026 pour
  les prestataires de services assujettis à la TVA ; export TEIF puis signature
  et dépôt — voir [l'étude de faisabilité](docs/etude-facture-electronique.md).
- **Ouverture à plusieurs associations** (hébergement, super administrateur,
  réclamations, abonnements Flouci ou virement, INPDP, prix) — voir
  [l'étude](docs/etude-saas.md).
- **Taux et seuils fiscaux.** Ils sont corrects pour la Tunisie au moment de
  l'écriture et paramétrables, mais ce sont des valeurs de droit : à
  reverifier à chaque loi de finances.

---

## Licence

© 2026 Youssef Ben Youssef. Tous droits réservés (voir [LICENSE](LICENSE)). Le code est publié pour consultation et évaluation ; toute réutilisation exige l'accord écrit de l'auteur.
