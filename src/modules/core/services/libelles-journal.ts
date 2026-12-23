/**
 * Libellés lisibles du journal d'activité — logique pure, testée.
 *
 * Le journal stocke des codes techniques (« tresorerie.fournisseur.evaluer »,
 * « EMETTRE_DOCUMENT ») et des noms de modèles (« FluxTresorerie »). Ils
 * restent tels quels en base : ce sont eux qui font foi en audit. Seul
 * l'affichage les traduit, par une règle générique plutôt qu'une table de
 * cent entrées qui serait fausse à la première action ajoutée.
 */

const ENTITES: Record<string, string> = {
  Avoir: "Avoir",
  BienInventaire: "Bien d'inventaire",
  BonCommande: "Bon de commande",
  BudgetPrevisionnel: "Budget",
  CharteDocument: "Charte de document",
  ChequeOuDette: "Chèque ou dette",
  Cotisation: "Cotisation",
  DeclarationFiscale: "Déclaration fiscale",
  DeclarationMensuelle: "Déclaration mensuelle",
  DemandeModificationBudget: "Demande de modification du budget",
  Document: "Document",
  Don: "Don",
  ElementCorbeille: "Corbeille",
  Facture: "Facture",
  FactureFournisseur: "Facture fournisseur",
  FicheClient: "Fiche client",
  FluxTresorerie: "Opération",
  Fournisseur: "Fournisseur",
  KPIHistorique: "Indicateur",
  Mandat: "Exercice",
  ModeleDocument: "Modèle de document",
  MouvementInterne: "Retrait ou versement",
  ObligationFiscale: "Obligation fiscale",
  Parametre: "Paramètre",
  Projet: "Affaire",
  RapportSyntheseTresorerie: "Rapport de synthèse",
  ReleveBancaire: "Relevé bancaire",
  StrategieFinanciere: "Stratégie financière",
  TypeRecu: "Famille de reçus",
  Utilisateur: "Compte",
};

const VERBES: Record<string, string> = {
  activer: "Activation",
  ajouter: "Ajout",
  annuler: "Annulation",
  archiver: "Archivage",
  basculer: "Bascule",
  cloturer: "Clôture",
  connexion: "Connexion",
  corriger: "Correction",
  creer: "Création",
  definir: "Définition",
  deposer: "Dépôt",
  desactiver: "Désactivation",
  emettre: "Émission",
  encaisser: "Encaissement",
  enregistrer: "Enregistrement",
  envoyer: "Envoi",
  evaluer: "Évaluation",
  generer: "Génération",
  importer: "Import",
  maj: "Mise à jour",
  marquer: "Marquage",
  modifier: "Modification",
  receptionner: "Réception",
  reinitialiser: "Réinitialisation",
  restaurer: "Restauration",
  retirer: "Retrait",
  rouvrir: "Réouverture",
  saisir: "Saisie",
  supprimer: "Suppression",
  valider: "Validation",
  verification: "Vérification",
  verifier: "Vérification",
  vider: "Vidage",
};

/** « FicheClient » → « fiche client » : repli pour une entité inconnue. */
function motsDe(camel: string): string {
  return camel
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
}

export function libelleEntite(entite: string): string {
  return ENTITES[entite] ?? (motsDe(entite).replace(/^./, (c) => c.toUpperCase()) || entite);
}

/**
 * Le verbe d'une action : « tresorerie.fournisseur.evaluer » → « Évaluation »,
 * « tresorerie.creerObligation » → « Création », « EMETTRE_DOCUMENT » →
 * « Émission ». Le premier segment (le module) est ignoré.
 */
export function libelleAction(action: string): string {
  const segments = action.includes(".")
    ? action.split(".").slice(1)
    : action.toLowerCase().split("_");
  // Un segment est un verbe connu, ou commence par un verbe (« creerObligation »).
  for (const segment of [...segments].reverse()) {
    const tete = segment.match(/^[a-z]+/)?.[0] ?? segment.toLowerCase();
    if (VERBES[segment.toLowerCase()]) return VERBES[segment.toLowerCase()];
    if (VERBES[tete]) return VERBES[tete];
  }
  return motsDe(segments.join(" ")).replace(/^./, (c) => c.toUpperCase()) || action;
}
