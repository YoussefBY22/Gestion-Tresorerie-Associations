# Facture électronique (TTN « El Fatoora ») : faisabilité pour l'application

*Étude du 23/12/2026 — à relire avec un expert-comptable avant toute décision.*

## En deux phrases

Depuis le **1er janvier 2026**, la facture électronique s'étend aux **prestations de services** (loi de finances 2026, article 53). Une association **assujettie à la TVA qui facture des services** (une junior-entreprise, par exemple) est concernée ; l'intégration dans l'application est faisable, en trois étapes, mais demande un **certificat de signature** et une **adhésion à TTN** au nom de chaque association.

## Ce que dit le texte

- **Base légale** : article 18 du code de la TVA ; décret gouvernemental n° 2016-1066 du 15 août 2016 (émission et conservation des factures électroniques) ; **article 53 de la loi n° 2025-17 du 12 décembre 2025** (loi de finances 2026), précisé par la **note commune n° 2/2026**.
- **Avant 2026**, l'obligation ne visait que les entreprises de la Direction des grandes entreprises dans leurs opérations avec l'État et les établissements publics, et la vente de médicaments et de carburants entre professionnels.
- **Depuis 2026**, elle vise les **prestataires de services**, professions non commerciales comprises (les notes d'honoraires sont assimilées aux factures). Ne sont pas visés : les documents qui ne tiennent pas lieu de facture (contrats, relevés, notes de débit) et les services accessoires à une vente.
- **Application graduelle** : l'obligation s'applique aux prestataires **ayant adhéré au réseau** ; qui a **déposé sa demande d'adhésion** sans l'avoir finalisée peut continuer la facture papier.
- **Sanction** : sans preuve de dépôt de la demande d'adhésion, **100 à 500 DT par facture non conforme, plafonnés à 50 000 DT par contrôle**.
- **Contenu d'une facture électronique** : les mentions d'une facture papier (date, identité, adresse et matricule du client, matricule du fournisseur, désignation, prix HT, taux et montant de TVA), plus la **signature électronique** de l'émetteur et une **référence unique attribuée par TTN**. Sur demande, une copie papier porte la mention « Copie de facture électronique enregistrée auprès de l'organisme agréé sous le numéro … ».
- **Droit à déduction** : l'acheteur qui détient une facture papier conforme garde son droit à déduction, même si l'émetteur n'a pas respecté la facturation électronique.

Un report de l'application complète à janvier 2027 a été évoqué dans la presse ; **non confirmé** à la date de cette étude.

## Les associations sont-elles concernées ?

| Situation | Concernée ? |
| --- | --- |
| Assujettie à la TVA (code TVA A, B ou P du matricule) et **facture des services** (études, formations, événements…) | **Oui** — déposer au moins la demande d'adhésion à TTN pour éviter l'amende |
| Non assujettie (code N) qui délivre des **reçus** (cotisations, dons) | Non : un reçu n'est pas une facture |
| Achète des services à un prestataire concerné | Indirectement : elle recevra des factures électroniques ; sa déduction reste acquise avec une facture conforme |

L'application lit déjà le code TVA dans le matricule fiscal : elle peut donc **prévenir** l'association concernée (veille juridique) et lui rappeler la demande d'adhésion.

## Comment fonctionne El Fatoora

1. **Adhésion** de l'émetteur auprès de TTN (Tunisie TradeNet), procédure décrite sur idaraty.tn, avec un **certificat électronique** (TunTrust, ex-ANCE) ou la signature mobile **DigiGo**.
2. **Format TEIF** : la facture est un fichier XML au schéma de TTN (version 1.8.x).
3. **Signature XAdES** du fichier XML avec le certificat de l'émetteur.
4. **Envoi** au service web de TTN (services SOAP de dépôt et de consultation ; environnement d'essai disponible pour les intégrateurs).
5. TTN **vérifie, enregistre et renvoie la référence unique** (et un QR code) à porter sur la facture.

Coûts : l'abonnement El Fatoora et le certificat TunTrust sont **payants** ; leurs tarifs ne sont **pas publiés** en ligne — à demander à TTN et à TunTrust. Des modules tiers existent (ex. un module Odoo à environ 420 USD), signe que l'intégration est éprouvée.

## Intégration proposée dans l'application

| Étape | Contenu | Effort | Dépend de |
| --- | --- | --- | --- |
| 1. **Export TEIF** | Produire le XML TEIF d'une facture émise (les données existent déjà : client, matricules, lignes, TVA, timbre) ; le valider contre le schéma | moyen | le schéma TEIF officiel |
| 2. **Signature** | Signer le XML : avec un jeton TunTrust (USB), la signature se fait sur le poste (outil de TunTrust) ; avec DigiGo, par l'API de TunTrust | élevé | certificat de l'association |
| 3. **Envoi et retour** | Déposer à TTN avec les identifiants de l'association, stocker la référence unique, l'imprimer sur le PDF (« Copie de facture électronique enregistrée sous le n° … ») | moyen | adhésion de l'association, accès au service de test de TTN |
| 4. **Factures reçues** | Importer le XML TEIF d'une facture reçue : plus d'OCR, montants exacts | faible | étape 1 |

**Recommandation** : faire l'étape 1 (export TEIF) et l'alerte de veille dès maintenant — utiles et sans coût ; lancer les étapes 2-3 quand une association pilote aura son certificat et son accès TTN (il faut un compte réel pour tester). Chaque association reste **titulaire** de son adhésion et de son certificat : l'application ne signe jamais à sa place.

## À faire avant de coder les étapes 2-3

- Obtenir de TTN la documentation officielle (schéma TEIF, services, environnement d'essai) et les tarifs ;
- obtenir de TunTrust les conditions du certificat « signature électronique » pour une personne morale, ou de DigiGo ;
- confirmer avec un expert-comptable le cas des associations assujetties partielles (code P).

## Sources

- KPMG Tunisie, *Circulaire fiscale n° 2 — Extension du champ d'application de la facture électronique*, février 2026 (article 53 LF 2026, note commune 2/2026).
- Deloitte, *Tunisie : les principales mesures de la loi de finances pour 2026*, avril 2026.
- Idaraty, procédure « Adhésion au système de facturation électronique ».
- Documentation de modules d'intégration publiés (TEIF 1.8.8, XAdES, DigiGo/TunTrust, services SOAP de TTN).
