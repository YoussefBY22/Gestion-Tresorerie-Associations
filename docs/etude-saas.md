# Ouvrir l'application à plusieurs associations : étude

*Étude du 23/12/2026, à la demande de Youssef : hébergement, super administrateur, réclamations, abonnements et paiement (Flouci, virement), conformité, marché et prix. Aucun code n'est engagé sur l'hébergement tant que le choix n'est pas fait.*

## Recommandation en bref

1. **Hébergement : une base séparée par association, chez nous, chiffrée**, avec export et sauvegarde dans le cloud de l'association (Google Drive, OneDrive). C'est l'option la plus fiable et la moins coûteuse à construire ; la séparation et le chiffrement rendent crédible la promesse « nous n'accédons pas à vos données ».
2. **Super administrateur** limité aux comptes, abonnements, réclamations et indicateurs agrégés (combien d'associations, de personnes connectées en ce moment) — jamais le contenu.
3. **Paiement** : Flouci pour le paiement en ligne (création + vérification par API) ; virement avec dépôt de l'ordre de virement, **validé automatiquement** en rapprochant les relevés de notre compte (la lecture de relevés PDF existe déjà dans l'application).
4. **Conformité** : déclaration à l'INPDP (loi organique 2004-63), hébergement en Tunisie ou autorisation de transfert, conditions d'utilisation et contrat de sous-traitance des données ; nos propres factures d'abonnement relèvent de la facture électronique si nous sommes assujettis à la TVA.
5. **Prix** : une offre gratuite limitée, puis **Essentiel ≈ 30 DT/mois** et **Complet ≈ 60 DT/mois**, remise annuelle et prix « réseau » pour les fédérations — à valider par une dizaine d'entretiens.

## 1. Où vivent les données

| | **A. Chez nous, une base par association** (recommandé) | **B. Chez l'association** (son appareil + son Drive) |
| --- | --- | --- |
| Principe | Un serveur, une base MongoDB **par association** (cloisonnement physique), chiffrée au repos ; nous ne gardons côté plateforme que les comptes et les abonnements | L'application tourne sur l'appareil ; les données sont synchronisées dans le Google Drive / OneDrive de l'association |
| Effort | Faible à moyen : l'application tourne déjà sur une base ; il faut choisir la base selon le compte connecté | Très élevé : réécriture presque complète (stockage local, synchronisation, conflits entre trésorier et président) |
| Fiabilité | Sauvegardes centralisées, rien ne se perd avec un téléphone | Perte possible si l'appareil ou le Drive sont mal gérés ; plusieurs personnes = conflits |
| « Nous n'accédons pas aux données » | Garanti par l'organisation (rôles, journaux, chiffrement par association) ; à écrire dans les CGU | Garanti par construction |
| Coût d'hébergement | Un serveur pour toutes les associations (quelques dizaines de dinars par mois au début) | Presque nul pour nous |
| Export, réversibilité | Export complet (PDF, CSV) et sauvegarde planifiée vers le Drive de l'association via l'API Google Drive (gratuite, autorisation donnée par l'association) | Natif |

**Pourquoi A** : B demanderait des mois pour un risque de perte plus élevé ; A garde l'application telle qu'elle est, et l'export vers le Drive de l'association lui donne la maîtrise de ses données.

## 2. Super administrateur

Ce qu'il voit : la liste des associations (nom, date d'inscription, offre, état du paiement), leurs comptes (activer, désactiver, réinitialiser un mot de passe), les **réclamations**, et des chiffres **agrégés** : associations actives, personnes connectées en ce moment, charge du serveur, place utilisée par association.

Ce qu'il ne voit pas : opérations, factures, adhérents, documents. Techniquement : l'espace « plateforme » n'a pas d'accès aux bases des associations ; le chiffrement par association et le journal des accès le rendent vérifiable.

Suspension pour impayé : lecture seule pendant un délai de grâce (l'association peut encore exporter ses données), puis suspension — jamais de suppression sans préavis.

## 3. Réclamations

Une page « Nous écrire » dans l'application : type (anomalie, nouvelle fonction, amélioration, question), description, capture facultative. Côté super administrateur : la file des demandes (association, date, type), une réponse, un **statut** (reçue, en cours, prévue — avec échéance —, réalisée, impossible) et un commentaire, visibles par l'association et notifiés dans l'application.

## 4. Abonnements et paiement

**En ligne — Flouci** (facilitateur de paiement autorisé par la Banque centrale) : notre serveur crée le paiement (`generate_payment`), l'association paie sur la page Flouci, puis nous **vérifions** (`verify_payment`, ou notification signée) avant d'activer l'abonnement. Environnement de test fourni ; les commissions ne sont pas publiées — à négocier.

**Par virement** : l'association dépose sa preuve (ordre ou avis de virement, photo ou PDF). Une lecture automatique fiable du compte bancaire n'existe pas en Tunisie (pas d'API bancaire ouverte) ; mais nous savons déjà **lire un relevé PDF** : en important le relevé de notre compte, chaque virement reçu (montant, date, libellé avec le nom de l'association ou la référence de l'abonnement) se rapproche de la preuve déposée, et l'abonnement s'active seul ; les cas douteux attendent une validation manuelle.

Chaque paiement donne lieu à une facture d'abonnement (et, si nous sommes assujettis, à une facture électronique TTN).

## 5. Conformité

- **Données personnelles** (loi organique n° 2004-63) : déclaration préalable du traitement à l'INPDP ; finalité limitée (tenue des comptes de l'association) ; sécurité ; **transfert à l'étranger soumis à autorisation** — d'où un hébergement en Tunisie de préférence.
- **Contrat** : conditions générales et contrat de sous-traitance (l'association reste responsable de ses données, nous en sommes le sous-traitant), durée de conservation, réversibilité.
- **Facture électronique** : nos factures d'abonnement sont des prestations de services (voir l'étude dédiée).
- **Sécurité** déjà en place : voir `docs/audit-securite.md` ; à ajouter pour plusieurs associations : sauvegardes chiffrées, supervision, tests d'intrusion périodiques.

## 6. Marché et prix

- **Taille** : environ **25 000 associations** (IFEDA, 2025), dont une minorité en règle (environ 7 000 selon un décompte de 2024) : le besoin de mise en conformité est réel, et l'administration publie des guides fiscaux pour les associations (2026).
- **Cibles prioritaires** : junior-entreprises (réseau de la CTJE, déjà demandeuses), associations sportives et culturelles qui reçoivent des subventions, associations financées de l'étranger (obligations renforcées).
- **Alternatives** : tableur (gratuit mais sans contrôle ni déclaration), logiciels comptables généralistes (Sage, Odoo : pensés pour les entreprises, sans registres du décret-loi 2011-88 ni reçus d'association).

| Offre | Pour qui | Contenu | Prix indicatif |
| --- | --- | --- | --- |
| Gratuite | Petite association | 1 exercice, opérations, reçus, budget | 0 DT |
| Essentiel | Association active | + factures, registres, rapprochement, rapports | ≈ 30 DT/mois |
| Complet | Association assujettie à la TVA (JE…) | + déclarations, retenues, OCR, assistant, plusieurs comptes | ≈ 60 DT/mois |
| Réseau | Fédérations, réseaux | Prix par association, tableau de bord du réseau | sur devis |

Paiement annuel : deux mois offerts. Ces prix sont à **valider** auprès d'une dizaine d'associations (entretiens, prévente) avant d'être publiés.

## 7. Étapes proposées

1. Décider l'option d'hébergement (A recommandé).
2. Espace plateforme : associations, comptes, abonnements, super administrateur (sans accès aux données).
3. Réclamations.
4. Paiement Flouci (test puis production) et virement avec rapprochement automatique.
5. Export et sauvegarde vers le Drive de l'association.
6. Déclaration INPDP, CGU, contrat de sous-traitance ; lancement pilote avec quelques junior-entreprises.

## Sources

- Documentation développeur Flouci (docs.flouci.com : création et vérification de paiement, notifications signées, environnement de test).
- La Presse (2025) et Webdo (2024), d'après le Centre IFEDA : nombre d'associations et part en règle.
- WMC (janvier 2026) : guide pratique de la fiscalité des associations.
- Loi organique n° 2004-63 du 27 juillet 2004 (protection des données personnelles).
