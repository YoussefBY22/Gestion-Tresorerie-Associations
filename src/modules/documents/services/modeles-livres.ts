import { COULEUR_PRIMAIRE_DEFAUT } from "@/modules/core/apparence";
import {
  A4,
  ENCADREMENT_DEFAUT,
  STYLE_TEXTE_DEFAUT,
  type Bloc,
  type Canevas,
  type Encadrement,
  type StyleTexte,
} from "./canevas";
import { completerJetons } from "./jetons-officiels";

/**
 * Les modèles de la JE, repris du classeur
 * « Template Reçu et facture.xlsx » du drive.
 *
 * Ils sont écrits ici en **données**, pas en code de dessin : ce sont des
 * canevas ordinaires, que le Trésorier ouvre et retouche à la souris comme
 * n'importe quel autre. Le jour où la JE change sa mise en page, personne n'a
 * besoin d'un développeur — et ces définitions ne servent plus qu'à repeupler
 * un modèle effacé par erreur.
 *
 * Les valeurs variables sont des jetons `{{champ}}`, posés aux emplacements
 * qu'occupaient les exemples du classeur.
 */

/*
 * Couleurs des modèles livrés.
 *
 * `MARQUE` reprend la couleur par défaut de l'application. Ce n'est qu'un
 * point de départ : ces modèles se dupliquent et se recolorent dans
 * l'éditeur de canevas, et la charte d'une famille de documents l'emporte
 * sur eux. On ne cherche donc pas à y brancher le paramétrage — un modèle
 * est une donnée qu'on modifie, pas un thème qu'on suit.
 */
const MARQUE = COULEUR_PRIMAIRE_DEFAUT;
const BLANC = "#ffffff";

/** Marge latérale commune aux deux modèles, en millimètres. */
const MARGE = 12;
const LARGEUR = A4.largeur - MARGE * 2;

let compteur = 0;
function id(prefixe: string): string {
  compteur += 1;
  return `${prefixe}-${compteur}`;
}

function style(ajouts: Partial<StyleTexte> = {}): StyleTexte {
  return { ...STYLE_TEXTE_DEFAUT, alignementVertical: "milieu", ...ajouts };
}

function cadre(ajouts: Partial<Encadrement> = {}): Encadrement {
  return { ...ENCADREMENT_DEFAUT, ...ajouts };
}

type Pose = { x: number; y: number; largeur: number; hauteur: number };

function texte(
  pose: Pose,
  contenu: string,
  plan: number,
  options: { style?: Partial<StyleTexte>; encadrement?: Partial<Encadrement>; marge?: number; nom?: string } = {}
): Bloc {
  return {
    id: id("txt"),
    type: "TEXTE",
    ...pose,
    plan,
    nom: options.nom,
    contenu,
    style: style(options.style),
    encadrement: cadre(options.encadrement),
    marge: options.marge ?? 1.5,
  };
}

function aplat(pose: Pose, fond: string, plan: number, nom?: string): Bloc {
  return {
    id: id("apl"),
    type: "RECTANGLE",
    ...pose,
    plan,
    nom,
    encadrement: cadre({ fond }),
  };
}

/* ------------------------------------------------------------------ */
/* Modèles officiels — reçu et facture                                 */
/* ------------------------------------------------------------------ */

/*
 * Repris du classeur « Template Reçu et facture » de l'association, aux
 * couleurs de l'application. Deux retours du trésorier y sont tenus :
 *   - le reçu ne porte que la signature du Trésorier et le cachet de
 *     l'association (le cotisant ne signe pas) ;
 *   - le montant payé s'écrit en chiffres et en lettres, dans un seul
 *     cadre aligné, plutôt qu'en « Somme arrêtée à ».
 * La facture porte la seule date de la facture (ni échéance, ni état) et
 * les coordonnées complètes de l'association qui l'émet.
 */
const TEINTE = "#eef2f8";
const FILET = "#d5dbe5";
const GRIS = "#5b6472";

function trait(pose: Pose, plan: number, orientation: "horizontale" | "verticale", couleur = MARQUE, epaisseur = 0.6): Bloc {
  return { id: id("trait"), type: "LIGNE", ...pose, plan, orientation, couleur, epaisseur };
}

function cadreVide(pose: Pose, plan: number, nom: string, ajouts: Partial<Encadrement> = {}): Bloc {
  return { id: id("cad"), type: "RECTANGLE", ...pose, plan, nom, encadrement: cadre({ bordure: FILET, epaisseurBordure: 0.3, ...ajouts }) };
}

function tableau(
  pose: Pose,
  plan: number,
  nom: string,
  colonnes: { entete: string; part: number; alignement: "gauche" | "centre" | "droite"; champ: string }[],
  hauteurLigne: number
): Bloc {
  return {
    id: id("tab"),
    type: "TABLEAU",
    ...pose,
    plan,
    nom,
    source: "lignes",
    lignesManuelles: [],
    bordure: FILET,
    epaisseurBordure: 0.3,
    colonnes,
    hauteurEntete: 9,
    hauteurLigne,
    styleEntete: style({ couleur: BLANC, gras: true, taille: 8.5, alignement: "centre" }),
    encadrementEntete: cadre({ fond: MARQUE }),
    styleCorps: style({ taille: 9.5, alignement: "centre" }),
    encadrementCorps: cadre({ bordure: FILET, epaisseurBordure: 0.3 }),
    zebrure: "",
  };
}

const titreSection = (pose: Pose, libelle: string, plan: number) =>
  texte(pose, libelle, plan, { style: { gras: true, taille: 8.5, couleur: MARQUE, majuscules: true }, marge: 0, nom: libelle });

export function canevasRecu(): Canevas {
  const blocs: Bloc[] = [];
  let plan = 0;
  const suivant = () => plan++;

  // Bandeau : l'association à gauche, la nature du reçu à droite.
  blocs.push(aplat({ x: MARGE, y: 12, largeur: LARGEUR, hauteur: 16 }, MARQUE, suivant(), "Bandeau"));
  blocs.push(
    texte({ x: MARGE + 2, y: 12, largeur: 100, hauteur: 16 }, "{{emetteurJE}}", suivant(), {
      style: { couleur: BLANC, gras: true, taille: 12, alignementVertical: "milieu" },
      marge: 2,
      nom: "Association",
    })
  );
  blocs.push(
    texte({ x: 96, y: 12, largeur: 100, hauteur: 16 }, "{{titreRecu}}", suivant(), {
      style: { couleur: BLANC, gras: true, taille: 12, alignement: "droite", alignementVertical: "milieu", majuscules: true },
      marge: 2,
      nom: "Titre",
    })
  );

  // Référence et date.
  blocs.push(
    texte({ x: MARGE, y: 32, largeur: 120, hauteur: 11 }, "Référence du reçu : {{reference}}", suivant(), {
      style: { gras: true, taille: 9.5, alignementVertical: "milieu" },
      encadrement: { bordure: FILET, epaisseurBordure: 0.3 },
      marge: 3,
      nom: "Référence",
    })
  );
  blocs.push(
    texte({ x: 136, y: 32, largeur: 62, hauteur: 11 }, "Date : {{date}}", suivant(), {
      style: { gras: true, taille: 9.5, alignement: "centre", alignementVertical: "milieu" },
      encadrement: { bordure: FILET, epaisseurBordure: 0.3 },
      marge: 3,
      nom: "Date",
    })
  );

  // L'association, et la personne qui a payé.
  blocs.push(titreSection({ x: MARGE, y: 49, largeur: 90, hauteur: 6 }, "Association", suivant()));
  blocs.push(titreSection({ x: 108, y: 49, largeur: 90, hauteur: 6 }, "Reçu de", suivant()));
  blocs.push(cadreVide({ x: MARGE, y: 55, largeur: 90, hauteur: 31 }, suivant(), "Cadre association"));
  blocs.push(cadreVide({ x: 108, y: 55, largeur: 90, hauteur: 31 }, suivant(), "Cadre payeur"));
  blocs.push(texte({ x: MARGE + 1, y: 56, largeur: 88, hauteur: 7 }, "{{emetteurJE}}", suivant(), { style: { gras: true, taille: 10 }, marge: 2 }));
  blocs.push(
    texte({ x: MARGE + 1, y: 63, largeur: 88, hauteur: 22 }, "{{coordonneesJE}}", suivant(), {
      style: { taille: 8.5, couleur: GRIS, interligne: 1.35, alignementVertical: "haut" },
      marge: 2,
      nom: "Coordonnées",
    })
  );
  blocs.push(texte({ x: 109, y: 56, largeur: 88, hauteur: 7 }, "{{payeur}}", suivant(), { style: { gras: true, taille: 10 }, marge: 2, nom: "Payeur" }));
  blocs.push(
    texte({ x: 109, y: 63, largeur: 88, hauteur: 22 }, "{{identitePayeur}}", suivant(), {
      style: { taille: 8.5, couleur: GRIS, interligne: 1.35, alignementVertical: "haut" },
      marge: 2,
      nom: "Identité du payeur",
    })
  );

  // Ce qui est payé.
  blocs.push(
    tableau(
      { x: MARGE, y: 92, largeur: LARGEUR, hauteur: 30 },
      suivant(),
      "Détail",
      [
        { entete: "Description", part: 5, alignement: "gauche", champ: "designation" },
        { entete: "Quantité", part: 1.2, alignement: "centre", champ: "quantite" },
        { entete: "Montant", part: 1.8, alignement: "droite", champ: "total" },
      ],
      11
    )
  );

  // Montant payé : en chiffres et en lettres, dans un seul cadre.
  blocs.push(aplat({ x: MARGE, y: 126, largeur: LARGEUR, hauteur: 21 }, TEINTE, suivant(), "Cadre montant"));
  blocs.push(cadreVide({ x: MARGE, y: 126, largeur: LARGEUR, hauteur: 21 }, suivant(), "Bord montant", { bordure: MARQUE, epaisseurBordure: 0.4 }));
  blocs.push(
    texte({ x: MARGE + 2, y: 127, largeur: 100, hauteur: 10 }, "Montant payé", suivant(), {
      style: { gras: true, taille: 11, couleur: MARQUE, alignementVertical: "milieu" },
      marge: 2,
    })
  );
  blocs.push(
    texte({ x: 104, y: 127, largeur: 92, hauteur: 10 }, "{{montantChiffres}}", suivant(), {
      style: { gras: true, taille: 13, alignement: "droite", alignementVertical: "milieu" },
      marge: 2,
      nom: "Montant en chiffres",
    })
  );
  blocs.push(
    texte({ x: MARGE + 2, y: 137, largeur: LARGEUR - 4, hauteur: 9 }, "En lettres : {{montantLettres}}", suivant(), {
      style: { taille: 9.5, alignementVertical: "milieu" },
      marge: 2,
      nom: "Montant en lettres",
    })
  );
  blocs.push(
    texte({ x: MARGE, y: 150, largeur: 120, hauteur: 7 }, "Mode de paiement : {{modePaiement}}", suivant(), {
      style: { taille: 9.5, alignementVertical: "milieu" },
      marge: 0,
    })
  );

  // Remerciement.
  blocs.push(aplat({ x: MARGE, y: 161, largeur: LARGEUR, hauteur: 9 }, MARQUE, suivant(), "Bandeau remerciement"));
  blocs.push(
    texte({ x: MARGE, y: 161, largeur: LARGEUR, hauteur: 9 }, "Nous vous remercions de votre confiance", suivant(), {
      style: { couleur: BLANC, gras: true, taille: 9.5, alignement: "centre", alignementVertical: "milieu" },
      nom: "Remerciement",
    })
  );

  // Seul le Trésorier signe, avec le cachet de l'association.
  blocs.push(texte({ x: 118, y: 177, largeur: 80, hauteur: 6 }, "Le {{qualiteEmetteur}}", suivant(), { style: { gras: true, taille: 10 }, marge: 0 }));
  blocs.push(texte({ x: 118, y: 183, largeur: 80, hauteur: 6 }, "{{emetteur}}", suivant(), { style: { taille: 9.5 }, marge: 0, nom: "Signataire" }));
  blocs.push(cadreVide({ x: 118, y: 191, largeur: 80, hauteur: 30 }, suivant(), "Cadre signature"));
  blocs.push(
    texte({ x: 118, y: 214, largeur: 80, hauteur: 6 }, "Signature et cachet de l'association", suivant(), {
      style: { taille: 7.5, couleur: GRIS, alignement: "centre", alignementVertical: "milieu" },
      marge: 0,
    })
  );

  blocs.push(
    texte({ x: MARGE, y: 280, largeur: LARGEUR, hauteur: 6 }, "Reçu délivré par {{emetteurJE}}, association régie par le décret-loi n° 2011-88.", suivant(), {
      style: { taille: 7.5, couleur: GRIS, alignement: "centre", alignementVertical: "milieu" },
      marge: 0,
      nom: "Mention",
    })
  );

  return { largeur: A4.largeur, hauteur: A4.hauteur, blocs };
}

export function canevasFacture(): Canevas {
  const blocs: Bloc[] = [];
  let plan = 0;
  const suivant = () => plan++;

  // L'association qui émet, avec ses coordonnées complètes.
  blocs.push(
    texte({ x: MARGE, y: 12, largeur: 105, hauteur: 9 }, "{{emetteurJE}}", suivant(), {
      style: { gras: true, taille: 13, couleur: MARQUE, alignementVertical: "milieu" },
      marge: 0,
      nom: "Association",
    })
  );
  blocs.push(trait({ x: MARGE, y: 23, largeur: 1, hauteur: 22 }, suivant(), "verticale", MARQUE, 0.8));
  blocs.push(
    texte({ x: MARGE + 3, y: 23, largeur: 100, hauteur: 22 }, "{{coordonneesJE}}", suivant(), {
      style: { taille: 8.5, couleur: GRIS, interligne: 1.35, alignementVertical: "haut" },
      marge: 0,
      nom: "Coordonnées",
    })
  );

  // Titre, numéro et date : la seule date imprimée est celle de la facture.
  blocs.push(
    texte({ x: 118, y: 11, largeur: 80, hauteur: 13 }, "Facture", suivant(), {
      style: { gras: true, taille: 24, couleur: MARQUE, alignement: "droite", alignementVertical: "milieu", majuscules: true },
      marge: 0,
      nom: "Titre",
    })
  );
  blocs.push(texte({ x: 118, y: 26, largeur: 80, hauteur: 6 }, "N° {{numero}}", suivant(), { style: { gras: true, taille: 10, alignement: "droite" }, marge: 0, nom: "Numéro" }));
  blocs.push(texte({ x: 118, y: 32, largeur: 80, hauteur: 6 }, "Date : {{dateEmission}}", suivant(), { style: { taille: 10, alignement: "droite" }, marge: 0, nom: "Date" }));

  // Objet à gauche, client à droite.
  blocs.push(titreSection({ x: MARGE, y: 54, largeur: 92, hauteur: 6 }, "Objet", suivant()));
  blocs.push(texte({ x: MARGE, y: 60, largeur: 92, hauteur: 20 }, "{{objet}}", suivant(), { style: { taille: 10, alignementVertical: "haut" }, marge: 0, nom: "Objet de la facture" }));
  blocs.push(aplat({ x: 110, y: 52, largeur: 88, hauteur: 31 }, TEINTE, suivant(), "Cadre client"));
  blocs.push(titreSection({ x: 113, y: 54, largeur: 82, hauteur: 6 }, "Client", suivant()));
  blocs.push(texte({ x: 113, y: 60, largeur: 82, hauteur: 7 }, "{{client}}", suivant(), { style: { gras: true, taille: 10.5 }, marge: 0, nom: "Client" }));
  blocs.push(
    texte({ x: 113, y: 67, largeur: 82, hauteur: 15 }, "{{identiteClient}}", suivant(), {
      style: { taille: 9, couleur: GRIS, interligne: 1.35, alignementVertical: "haut" },
      marge: 0,
      nom: "Adresse et MF du client",
    })
  );

  // Détail.
  blocs.push(
    tableau(
      { x: MARGE, y: 90, largeur: LARGEUR, hauteur: 48 },
      suivant(),
      "Prestations",
      [
        { entete: "Description", part: 3.8, alignement: "gauche", champ: "designation" },
        { entete: "Qté", part: 0.6, alignement: "centre", champ: "quantite" },
        { entete: "P.U. HT", part: 1.3, alignement: "droite", champ: "prixUnitaire" },
        { entete: "Total HT", part: 1.3, alignement: "droite", champ: "totalHT" },
        { entete: "TVA", part: 0.7, alignement: "centre", champ: "tauxTVA" },
        { entete: "Montant TVA", part: 1.45, alignement: "droite", champ: "totalTVA" },
        { entete: "Total TTC", part: 1.35, alignement: "droite", champ: "total" },
      ],
      9
    )
  );

  // Totaux, à droite.
  const totaux: [string, string][] = [
    ["Total HT", "{{totalHT}}"],
    ["TVA ({{tauxTVA}})", "{{totalTVA}}"],
    ["Total TTC", "{{totalTTC}}"],
    ["Timbre fiscal", "{{timbreFiscal}}"],
  ];
  totaux.forEach(([libelle, jeton], i) => {
    const y = 144 + i * 7;
    blocs.push(cadreVide({ x: 118, y, largeur: 80, hauteur: 7 }, suivant(), `Ligne ${libelle}`));
    blocs.push(texte({ x: 120, y, largeur: 44, hauteur: 7 }, libelle, suivant(), { style: { taille: 9, alignementVertical: "milieu" }, marge: 0 }));
    blocs.push(texte({ x: 160, y, largeur: 36, hauteur: 7 }, jeton, suivant(), { style: { taille: 9, alignement: "droite", alignementVertical: "milieu" }, marge: 0 }));
  });
  blocs.push(aplat({ x: 118, y: 172, largeur: 80, hauteur: 9 }, MARQUE, suivant(), "Net à payer"));
  blocs.push(texte({ x: 120, y: 172, largeur: 44, hauteur: 9 }, "Net à payer", suivant(), { style: { gras: true, taille: 10, couleur: BLANC, alignementVertical: "milieu" }, marge: 0 }));
  blocs.push(
    texte({ x: 156, y: 172, largeur: 40, hauteur: 9 }, "{{netAPayer}} DT", suivant(), {
      style: { gras: true, taille: 10, couleur: BLANC, alignement: "droite", alignementVertical: "milieu" },
      marge: 0,
      nom: "Montant net",
    })
  );

  // Somme en lettres, à gauche des totaux.
  blocs.push(texte({ x: MARGE, y: 146, largeur: 100, hauteur: 6 }, "Arrêtée la présente facture à la somme de :", suivant(), { style: { taille: 8.5, couleur: GRIS }, marge: 0 }));
  blocs.push(texte({ x: MARGE, y: 152, largeur: 100, hauteur: 16 }, "{{montantLettres}}", suivant(), { style: { gras: true, taille: 9.5, alignementVertical: "haut" }, marge: 0, nom: "Somme en lettres" }));

  // Mention fiscale et cachet.
  blocs.push(titreSection({ x: MARGE, y: 190, largeur: 100, hauteur: 6 }, "Informations additionnelles", suivant()));
  blocs.push(texte({ x: MARGE, y: 196, largeur: 100, hauteur: 18 }, "{{mentionFiscale}}", suivant(), { style: { taille: 8.5, interligne: 1.3, alignementVertical: "haut" }, marge: 0, nom: "Mention fiscale" }));
  blocs.push(texte({ x: 118, y: 188, largeur: 80, hauteur: 6 }, "Cachet et signature", suivant(), { style: { gras: true, taille: 9 }, marge: 0 }));
  blocs.push(cadreVide({ x: 118, y: 194, largeur: 80, hauteur: 28 }, suivant(), "Cadre cachet"));

  blocs.push(
    texte({ x: MARGE, y: 228, largeur: LARGEUR, hauteur: 7 }, "Merci d'avoir choisi notre association.", suivant(), {
      style: { gras: true, taille: 9.5, couleur: MARQUE },
      marge: 0,
      nom: "Remerciement",
    })
  );

  // Pied : coordonnées et banque.
  blocs.push(trait({ x: MARGE, y: 248, largeur: LARGEUR, hauteur: 1 }, suivant(), "horizontale", MARQUE, 0.6));
  blocs.push(texte({ x: MARGE, y: 252, largeur: 90, hauteur: 6 }, "Coordonnées", suivant(), { style: { gras: true, taille: 9 }, marge: 0 }));
  blocs.push(texte({ x: MARGE, y: 258, largeur: 90, hauteur: 18 }, "{{contactsJE}}", suivant(), { style: { taille: 8.5, interligne: 1.35, alignementVertical: "haut" }, marge: 0, nom: "Contacts" }));
  blocs.push(texte({ x: 110, y: 252, largeur: 88, hauteur: 6 }, "Détails bancaires", suivant(), { style: { gras: true, taille: 9 }, marge: 0 }));
  blocs.push(texte({ x: 110, y: 258, largeur: 88, hauteur: 18 }, "{{banqueJE}}", suivant(), { style: { taille: 8.5, interligne: 1.35, alignementVertical: "haut" }, marge: 0, nom: "Banque" }));
  blocs.push(
    texte({ x: MARGE, y: 282, largeur: LARGEUR, hauteur: 6 }, "Association régie par le décret-loi n° 2011-88.", suivant(), {
      style: { taille: 7.5, couleur: GRIS, alignement: "centre", alignementVertical: "milieu" },
      marge: 0,
      nom: "Mention",
    })
  );

  return { largeur: A4.largeur, hauteur: A4.hauteur, blocs };
}

/** Les modèles livrés avec l'application, par famille du catalogue. */
export const CANEVAS_LIVRES: Record<string, () => Canevas> = {
  RECU_COTISATION: canevasRecu,
  RECU_DON: canevasRecu,
  RECU_PRODUIT: canevasRecu,
  RECU_JOB: canevasRecu,
  RECU_INTEGRATION: canevasRecu,
  RECU_DIVERS: canevasRecu,
  FACTURE_CLIENT: canevasFacture,
  DEVIS_CLIENT: canevasFacture,
  FACTURE_AVOIR: canevasFacture,
  BON_COMMANDE: canevasFacture,
};

/** Canevas de départ pour une famille, ou une page vide si elle est inconnue. */
export function canevasLivre(modele: string): Canevas {
  const fabrique = CANEVAS_LIVRES[modele];
  return fabrique
    ? fabrique()
    : { largeur: A4.largeur, hauteur: A4.hauteur, blocs: [] };
}

/* ------------------------------------------------------------------ */
/* Jeux d'exemple                                                      */
/* ------------------------------------------------------------------ */

/**
 * Jeux d'exemple, **par famille de document**.
 *
 * Deux règles, et elles ont coûté cher avant d'être écrites.
 *
 * **Chaque famille ne montre que ses propres champs.** Un reçu de cotisation
 * n'a ni taux de TVA ni droit de timbre ; les lui proposer revient à inviter
 * à poser sur la pièce un jeton qui restera vide. Auparavant, tout ce qui
 * n'était pas une facture recevait le contrat du reçu de cotisation —
 * y compris un certificat de retenue à la source.
 *
 * **Le jeu d'exemple est le contrat d'émission, pas un décor.** C'est lui que
 * l'aperçu emploie et lui dont se déduit la palette de l'éditeur : un champ
 * qui figure ici et que l'action d'émission ne remet pas au moteur produit un
 * aperçu complet et une pièce réelle trouée. Toute valeur ajoutée ici doit
 * donc l'être d'abord dans l'action qui émet la famille.
 *
 * Les valeurs sont volontairement reconnaissables comme fausses : un aperçu
 * ne doit jamais pouvoir être pris pour une pièce émise.
 */

/**
 * Identité de la JE, commune à toutes les familles.
 *
 * Injectée à l'émission depuis le paramétrage — voir
 * `services/identite-je.ts`. Elle n'est donc plus un décor d'aperçu.
 */
const IDENTITE: Record<string, unknown> = {
  emetteurJE: "Mon association",
  sigleJE: "ASSOCIATION",
  adresseJE: "12 rue de l'Exemple, 1000 Ville",
  matriculeFiscal: "0000000X/X/X/000",
  telephoneJE: "+216 00 000 000",
  emailJE: "contact@exemple.org",
  siteJE: "exemple.org",
  banque: "Banque exemple",
  compteBancaire: "00 000 0000000000000 00",
};

/** Ce que porte toute pièce émise, quelle que soit sa famille. */
const PIECE: Record<string, unknown> = {
  ...IDENTITE,
  reference: "XXX-000-2627",
  mandat: "2026-2027",
  emetteur: "Trésorier du mandat",
};

const EXEMPLES: Record<string, Record<string, unknown>> = {
  /* Reçu de cotisation — `actions/cotisations.ts`. */
  RECU_COTISATION: {
    ...PIECE,
    reference: "RC001-COT-2627",
    membre: "Exemple de membre",
    email: "membre@exemple.tn",
    cin: "00000000",
    qualite: "Membre",
    montant: 30,
    modePaiement: "Espèces",
    datePaiement: "09/08/2026",
  },

  /* Facture client — `actions/recus.ts`, `emettreFacturePdf`. */
  FACTURE_CLIENT: {
    ...PIECE,
    reference: "FAE-001-2627",
    numero: "F-2627-001",
    client: "Société exemple",
    adresseClient: "Adresse complète du client",
    matriculeClient: "0000000/X/X/X/000",
    objet: "Objet de la prestation",
    totalHT: "1 500,000",
    tauxTVA: "19 %",
    totalTVA: "285,000",
    timbreFiscal: "1,000",
    totalTTC: "1 785,000",
    netAPayer: "1 786,000",
    mentionFiscale:
      "L'association, en tant que telle, est exonérée de la retenue à la source.",
    dateEmission: "08/09/2026",
    echeance: "08/10/2026",
    payeeLe: "",
    // Colonnes d'un tableau dont la source est `lignes` — elles ne figurent
    // pas dans la palette, puisqu'il y en a une par prestation.
    lignes: [
      {
        designation: "Prestation d'exemple",
        quantite: 1,
        prixUnitaire: "1 500,000",
        totalHT: "1 500,000",
        tauxTVA: "19 %",
        totalTVA: "285,000",
        total: "1 785,000",
      },
    ],
  },

  /* Facture d'avoir — `actions/avoirs.ts`. */
  FACTURE_AVOIR: {
    ...PIECE,
    reference: "AV001-2627",
    numero: "AV001-2627",
    factureNumero: "F-2627-001",
    factureDate: "08/09/2026",
    factureMontantHT: 1500,
    client: "Société exemple",
    clientMatriculeFiscal: "0000000/X/X/X/000",
    montantHT: 500,
    tauxTVA: 19,
    motif: "Motif de la correction",
    dateEmission: "16/10/2026",
    annulationTotale: false,
  },

  /* Devis client — `crm/actions/devis.ts`, `genererDevis`. */
  DEVIS_CLIENT: {
    ...PIECE,
    reference: "DV001-2627",
    client: "Société exemple",
    clientMatriculeFiscal: "0000000/X/X/X/000",
    contact: "Nom du contact",
    objet: "Objet du devis",
    remisePourcent: 0,
    tauxTVA: 19,
    dateEmission: "16/10/2026",
    finValidite: "15/11/2026",
    delaiRealisation: "6 semaines",
    conditionsPaiement: "50 % à la commande, 50 % à la livraison.",
    lignes: [
      {
        designation: "Prestation d'exemple",
        quantite: 4,
        uniteLibelle: "jour/homme",
        prixUnitaire: 500,
      },
    ],
  },

  /* Bon de commande — `actions/bons-commande.ts`. */
  BON_COMMANDE: {
    ...PIECE,
    reference: "BC001-2627",
    numero: "BC001-2627",
    fournisseur: "Fournisseur exemple",
    fournisseurAdresse: "Adresse du fournisseur",
    fournisseurMatriculeFiscal: "0000000/X/X/X/000",
    objet: "Objet de la commande",
    tauxTVA: 19,
    sectionBudget: "Section budgétaire",
    dateEmission: "16/10/2026",
    livraisonPrevue: "02/11/2026",
    lignes: [
      { designation: "Article d'exemple", quantite: 4, prixUnitaire: 120 },
    ],
  },

  /* Certificat de retenue à la source — `actions/certificats-ras.ts`. */
  CERTIFICAT_RAS: {
    ...PIECE,
    reference: "RAS-001-2627",
    retenteur: "Mon association",
    retenteurMatriculeFiscal: "1234567A/A/M/000",
    beneficiaire: "Prestataire exemple",
    beneficiaireMatriculeFiscal: "0000000/X/X/X/000",
    beneficiaireAdresse: "Adresse du prestataire",
    factureReference: "F-2026-000",
    factureDate: "20/09/2026",
    natureOperation: "Nature de la prestation",
    montantTTC: 1191,
    typePrestataire: "HONORAIRES_REEL",
    dateReglement: "05/10/2026",
    modeReglement: "VIREMENT",
    dateEmission: "06/10/2026",
  },
};

/** Reçu d'encaissement — `documents/actions/documents.ts`. */
const RECU_ENCAISSEMENT: Record<string, unknown> = {
  ...PIECE,
  reference: "RC001-DON-2627",
  nature: "RECU_DON",
  titrePersonnalise: "",
  tiers: "Nom du tiers",
  montant: 250,
  date: "09/08/2026",
  objet: "Objet de l'encaissement",
  modePaiement: "Espèces",
  notes: "",
  lignes: [{ designation: "Désignation d'exemple", quantite: 1 }],
};

export function donneesExemple(modele: string): Record<string, unknown> {
  // Les autres reçus de la trésorerie partagent le contrat de l'encaissement.
  // Famille sans contrat déclaré : seulement ce que porte toute pièce. Mieux
  // vaut une palette courte qu'une palette qui promet ce qui ne viendra pas.
  const base = EXEMPLES[modele] ?? (modele.startsWith("RECU_") ? RECU_ENCAISSEMENT : PIECE);
  // Les champs calculés à l'émission (montant en lettres, coordonnées…) le
  // sont aussi pour l'aperçu et la palette : même contrat des deux côtés.
  return completerJetons(modele, base, IDENTITE);
}

/**
 * Champs qu'un modèle peut poser, par famille — la palette de l'éditeur.
 * Elle se déduit du jeu d'exemple : un champ affichable est un champ qu'on
 * sait remplir, et les deux listes ne peuvent donc pas diverger.
 */
export function champsDisponibles(
  modele: string
): { jeton: string; exemple: string }[] {
  const exemple = donneesExemple(modele);
  return Object.entries(exemple)
    .filter(([, v]) => !Array.isArray(v))
    .map(([jeton, v]) => ({ jeton, exemple: String(v) }))
    .sort((a, b) => a.jeton.localeCompare(b.jeton, "fr"));
}
