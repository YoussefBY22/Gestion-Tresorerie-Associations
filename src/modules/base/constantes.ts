/**
 * Énumérations et libellés du socle — **sans Mongoose**.
 *
 * Pourquoi un fichier à part plutôt que les laisser dans les modèles : un
 * composant client qui importe un fichier de modèle tire Mongoose entier
 * dans le bundle du navigateur, et la page tombe sur
 * `Can't resolve 'async_hooks'`. L'erreur est franche, mais elle n'arrive
 * qu'à l'exécution de cette page-là — autant ne pas pouvoir la commettre.
 *
 * Les modèles importent ces valeurs ; les écrans aussi. Il n'y a donc qu'une
 * liste, et un statut ajouté sans son libellé se verrait tout de suite.
 */

/*
 * Le type d'une affaire est aussi le **motif de sa facture** : une
 * association ne facture pas que des projets. Elle facture le sponsoring
 * (une visibilité offerte en échange : c'est une prestation, soumise à la
 * TVA), l'inscription d'une entreprise à un événement, une formation, la
 * location d'une salle ou d'un stand, la vente de produits. Un soutien
 * **sans contrepartie** n'est pas facturé : c'est un don, porté au registre
 * des dons avec son reçu.
 */
export const TYPES_PROJET = [
  "PRESTATION",
  "SPONSORING",
  "EVENEMENT",
  "FORMATION",
  "LOCATION",
  "VENTE",
  "AUTRE",
  "INTERNE",
] as const;
export type TypeProjet = (typeof TYPES_PROJET)[number];

export const STATUTS_PROJET = [
  "EN_COURS",
  "LIVRE",
  "CLOS",
  "ANNULE",
] as const;
export type StatutProjet = (typeof STATUTS_PROJET)[number];

export const LIBELLES_TYPE_PROJET: Record<string, string> = {
  PRESTATION: "Projet",
  SPONSORING: "Sponsoring",
  EVENEMENT: "Événement",
  FORMATION: "Formation",
  LOCATION: "Location",
  VENTE: "Vente",
  AUTRE: "Autre",
  INTERNE: "Interne",
};

/** Motifs proposés à la facturation, dans l'ordre de l'écran (sans « Interne »). */
export const MOTIFS_FACTURE = [
  "PRESTATION",
  "SPONSORING",
  "EVENEMENT",
  "FORMATION",
  "LOCATION",
  "VENTE",
  "AUTRE",
] as const satisfies readonly TypeProjet[];
export type MotifFacture = (typeof MOTIFS_FACTURE)[number];

/** Ce que recouvre chaque motif, en une ligne (aide du formulaire). */
export const AIDES_MOTIF_FACTURE: Record<MotifFacture, string> = {
  PRESTATION: "Étude, mission ou service réalisé pour un client.",
  SPONSORING: "Visibilité offerte en échange (logo, stand, mention). Sans contrepartie, c'est un don : registre des dons.",
  EVENEMENT: "Inscription, participation ou stand payés par une entreprise.",
  FORMATION: "Formation ou atelier payant.",
  LOCATION: "Salle, matériel ou espace mis à disposition.",
  VENTE: "Produits, publications, articles.",
  AUTRE: "Toute autre prestation facturée.",
};

/** Exemple d'objet, pour guider la saisie. */
export const EXEMPLES_OBJET_FACTURE: Record<MotifFacture, string> = {
  PRESTATION: "Étude de marché",
  SPONSORING: "Sponsoring du gala annuel",
  EVENEMENT: "Inscription au forum entreprises",
  FORMATION: "Formation Excel avancé",
  LOCATION: "Location de la salle de conférence",
  VENTE: "Vente de 50 agendas",
  AUTRE: "Objet de la facture",
};

export const LIBELLES_STATUT_PROJET: Record<string, string> = {
  EN_COURS: "En cours",
  LIVRE: "Livré",
  CLOS: "Clos",
  ANNULE: "Annulé",
};
