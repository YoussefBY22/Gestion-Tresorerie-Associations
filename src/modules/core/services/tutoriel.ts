/**
 * Visite guidée — contenu (logique pure, testée).
 *
 * Chaque page est faite des mêmes composants (en-tête, chiffre clé, actions,
 * recherche, filtres, export) ; ils portent un repère `data-tour`. La visite
 * enchaîne les repères présents sur la page, avec un texte par défaut que
 * chaque page peut préciser. Une étape dont le repère manque est sautée :
 * la visite reste juste même quand une page change.
 */

export type Etape = { cible: string; titre: string; texte: string };

/** Ordre et textes par défaut des repères communs. */
const COMMUNES: Etape[] = [
  { cible: "navigation", titre: "Les rubriques", texte: "Toute l'application, rangée par thème : comptes, facturation, registres, fiscalité, pilotage." },
  { cible: "titre-page", titre: "Cette page", texte: "Le titre dit où vous êtes ; la ligne grise, sur quel exercice vous travaillez." },
  { cible: "aide", titre: "L'aide", texte: "Le « ? » explique la page ou le champ. Survolez-le ou touchez-le." },
  { cible: "chiffre-cle", titre: "Le chiffre qui compte", texte: "La carte encadrée donne l'information principale de la page." },
  { cible: "actions-page", titre: "Les actions", texte: "Le bouton plein est l'action principale de la page ; les autres sont secondaires." },
  { cible: "recherche", titre: "Retrouver une ligne", texte: "Tapez un nom, une catégorie ou une référence : la liste se filtre au fur et à mesure." },
  { cible: "filtres", titre: "Filtrer", texte: "Affinez par type, compte, statut… « Effacer » remet tout." },
  { cible: "exporter", titre: "Exporter", texte: "Télécharge la liste affichée (filtres compris) en CSV, à ouvrir dans Excel ou LibreOffice." },
  { cible: "pied-barre", titre: "Notifications, corbeille, thème", texte: "Les alertes, les éléments supprimés (restaurables 30 jours) et le choix clair / sombre." },
  { cible: "compte", titre: "Votre compte", texte: "Changer votre mot de passe et générer vos codes de secours en cas d'oubli." },
];

/** Précisions par page (même repère : le texte remplace celui par défaut). */
const PAR_PAGE: Record<string, Partial<Record<string, Omit<Etape, "cible">>>> = {
  "/": {
    "chiffre-cle": { titre: "Le solde", texte: "La trésorerie totale, caisse et banque, avec sa courbe sur l'exercice et le seuil d'alerte en pointillés." },
    "actions-page": { titre: "Saisir", texte: "« Nouvelle opération » pour une entrée ou une sortie d'argent ; « Nouvelle facture » pour facturer un client." },
  },
  "/tresorerie/flux": {
    "actions-page": { titre: "Nouvelle opération", texte: "Une entrée ou une sortie d'argent : tiers, montant, catégorie, compte. La pièce justificative peut s'ajouter plus tard." },
  },
  "/tresorerie/caisse": {
    "actions-page": { titre: "Caisse et banque", texte: "« Retrait ou versement » pour un mouvement entre la caisse et la banque ; « Saisir un relevé » pour rapprocher le solde bancaire." },
  },
  "/tresorerie/budget": {
    "actions-page": { titre: "Exporter en PDF", texte: "Génère le budget prévisionnel en PDF, prêt à présenter à l'assemblée générale. Il est aussi rangé dans Documents." },
  },
  "/tresorerie/factures": {
    "actions-page": { titre: "Nouvelle facture", texte: "Facturer un client sur une affaire. Une facture payée s'encaisse depuis sa ligne (survol puis « Encaisser »)." },
  },
  "/tresorerie/declaration": {
    "actions-page": { titre: "Déclaration du mois", texte: "Chaque mois se clôture dans l'ordre ; la clôture fige les totaux et génère le document à déposer." },
  },
  "/admin/parametrage": {
    "chiffre-cle": { titre: "Paramétrage", texte: "Identité de la structure, couleurs (palettes ou personnalisées), fond de l'écran de connexion." },
  },
};

/** Les étapes d'une page, dans l'ordre, textes précisés. */
export function etapesPour(chemin: string): Etape[] {
  const precisions = PAR_PAGE[chemin] ?? {};
  return COMMUNES.map((e) => ({ ...e, ...(precisions[e.cible] ?? {}) }));
}

/** Seules les étapes dont le repère est présent sur la page. */
export function etapesPresentes(etapes: Etape[], present: (cible: string) => boolean): Etape[] {
  return etapes.filter((e) => present(e.cible));
}

type Rect = { top: number; left: number; bottom: number; right: number; width: number; height: number };
type Taille = { largeur: number; hauteur: number };
export type PlacementBulle = {
  cote: "dessous" | "dessus" | "droite" | "dedans";
  top: number;
  left: number;
  /** Position de la flèche le long du bord (absente quand la bulle est posée sur l'élément). */
  fleche?: number;
};

/**
 * Où poser la bulle de la visite : sous l'élément, sinon au-dessus, sinon à
 * sa droite (élément très haut, comme la barre latérale), sinon par-dessus,
 * en bas de l'écran. La bulle reste toujours entière dans la fenêtre.
 */
export function placerBulle(cadre: Rect, bulle: Taille, vue: Taille, ecart = 18): PlacementBulle {
  const bord = 12;
  const borne = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));
  const left = borne(cadre.left + cadre.width / 2 - bulle.largeur / 2, bord, vue.largeur - bulle.largeur - bord);
  const flecheH = borne(cadre.left + cadre.width / 2 - left, 20, bulle.largeur - 20);
  if (cadre.bottom + ecart + bulle.hauteur + bord <= vue.hauteur) {
    return { cote: "dessous", top: cadre.bottom + ecart, left, fleche: flecheH };
  }
  if (cadre.top - ecart - bulle.hauteur >= bord) {
    return { cote: "dessus", top: cadre.top - ecart - bulle.hauteur, left, fleche: flecheH };
  }
  if (cadre.right + ecart + bulle.largeur + bord <= vue.largeur) {
    // Vise le haut de la partie visible de l'élément (son premier lien).
    const haut = Math.max(cadre.top, 0);
    const centre = (haut + Math.min(cadre.bottom, vue.hauteur, haut + 80)) / 2;
    const top = borne(centre - 32, bord, vue.hauteur - bulle.hauteur - bord);
    return { cote: "droite", top, left: cadre.right + ecart, fleche: borne(centre - top, 16, bulle.hauteur - 16) };
  }
  return { cote: "dedans", top: borne(vue.hauteur - bulle.hauteur - bord, bord, vue.hauteur), left };
}
