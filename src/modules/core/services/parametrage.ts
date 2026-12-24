import { cache } from "react";
import { COULEUR_PRIMAIRE_DEFAUT } from "@/modules/core/apparence";
import { connectDb } from "@/lib/db";
import { ParametreModel } from "@/modules/core/models/Parametre";
import {
  MODULES_REGISTRE,
  cleActivation,
  type DefinitionModule,
} from "@/modules/core/modules-registry";
import type { ModuleCode } from "@/modules/core/rbac";

/**
 * Service de paramétrage — ADR-007.
 *
 * Règle de résolution d'une valeur :
 *   valeur en base  →  sinon défaut du catalogue  →  sinon `undefined`.
 *
 * Conséquence voulue : ajouter un paramètre = ajouter une ligne au catalogue
 * ci-dessous, sans script de migration. Et si MongoDB est injoignable, on
 * retombe sur les défauts : l'application reste navigable (convention du projet).
 */

export type TypeParametre = "BOOLEEN" | "TEXTE" | "NOMBRE" | "JSON";
export type CategorieParametre =
  | "MODULES"
  | "GENERAL"
  | "APPARENCE"
  | "INTEGRATIONS"
  | "METIER";

export type DefinitionParametre = {
  cle: string;
  libelle: string;
  description?: string;
  type: TypeParametre;
  categorie: CategorieParametre;
  defaut: unknown;
  /** Valeurs autorisées pour les paramètres à choix fermé. */
  options?: { valeur: string; libelle: string }[];
};

/* ------------------------------------------------------------------ */
/* Catalogue des paramètres                                            */
/* ------------------------------------------------------------------ */

const PARAMETRES_METIER: DefinitionParametre[] = [
  {
    cle: "general.nomStructure",
    libelle: "Nom de la structure",
    description: "Affiché dans l'en-tête, les exports et les documents générés.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "Mon association",
  },
  {
    cle: "general.sloganStructure",
    libelle: "Slogan",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.adresseStructure",
    libelle: "Adresse de la structure",
    description:
      "Figure sur les documents émis (factures, reçus, certificats) via le jeton {{adresseJE}}.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.matriculeFiscal",
    libelle: "Matricule fiscal",
    description:
      "Obligatoire sur une facture tunisienne. Figure via le jeton {{matriculeFiscal}}.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.prorataTVA",
    libelle: "Prorata de déduction de TVA (%)",
    description:
      "Assujetti partiel (code TVA « P » du matricule) : part de la TVA déductible, d'après le chiffre d'affaires taxable de l'an passé. 100 sinon.",
    type: "NOMBRE",
    categorie: "GENERAL",
    defaut: 100,
  },
  {
    cle: "general.emailContact",
    libelle: "E-mail de contact",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.telephoneContact",
    libelle: "Téléphone de contact",
    description:
      "Format international sans espaces (ex. +21612345678) — utilisé par les liens WhatsApp.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.siteWeb",
    libelle: "Site web de l'association",
    description: "Imprimé dans les coordonnées des factures et des reçus.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.banque",
    libelle: "Banque",
    description: "Imprimée sur les factures, pour le paiement par virement.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.rib",
    libelle: "RIB",
    description: "Relevé d'identité bancaire (20 chiffres), imprimé sur les factures.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "general.urlPublique",
    libelle: "Adresse publique de l'application",
    description:
      "Base des liens envoyés par e-mail. Sans elle, un lien pointerait vers localhost.",
    type: "TEXTE",
    categorie: "GENERAL",
    defaut: "",
  },
  {
    cle: "apparence.couleurPrimaire",
    libelle: "Couleur principale",
    description:
      "Couleur des boutons, liens et courbes, et couleur par défaut des documents émis. Le thème sombre l'éclaircit automatiquement.",
    type: "TEXTE",
    categorie: "APPARENCE",
    defaut: COULEUR_PRIMAIRE_DEFAUT,
  },
  {
    cle: "apparence.couleurSecondaire",
    libelle: "Couleur secondaire",
    description: "Couleur de la barre latérale. Son texte passe en clair ou en sombre selon la teinte.",
    type: "TEXTE",
    categorie: "APPARENCE",
    defaut: "#1b2331",
  },
  {
    cle: "apparence.themeDefaut",
    libelle: "Thème par défaut",
    description:
      "Thème appliqué aux personnes qui n'ont pas encore fait de choix.",
    type: "TEXTE",
    categorie: "APPARENCE",
    defaut: "systeme",
    options: [
      { valeur: "clair", libelle: "Clair" },
      { valeur: "sombre", libelle: "Sombre" },
      { valeur: "systeme", libelle: "Selon le système" },
    ],
  },
  {
    cle: "apparence.fondConnexion",
    libelle: "Fond de l'écran de connexion",
    description: "Décor affiché derrière le formulaire de connexion. « Uni » convient aux ordinateurs modestes.",
    type: "TEXTE",
    categorie: "APPARENCE",
    defaut: "aurore",
    options: [
      { valeur: "aurore", libelle: "Aurore" },
      { valeur: "vagues", libelle: "Vagues" },
      { valeur: "courbe", libelle: "Courbe de trésorerie" },
      { valeur: "points", libelle: "Trame de points" },
      { valeur: "uni", libelle: "Uni, sans animation" },
    ],
  },
  {
    cle: "apparence.themeVerrouille",
    libelle: "Verrouiller le thème",
    description:
      "Empêche les membres de changer de thème ; le thème par défaut s'impose.",
    type: "BOOLEEN",
    categorie: "APPARENCE",
    defaut: false,
  },
  /*
   * Les raccourcis WhatsApp / e-mail et les règles métier (relance de
   * prospects, capacité en jours/homme, seuil de satisfaction, fréquence des
   * rapports) venaient de l'ancien ERP : aucun écran de la Trésorerie ne les
   * lisait. Les proposer au réglage laissait croire qu'ils agissaient.
   */
];

/** Un paramètre d'activation par module désactivable, généré depuis le registre. */
const PARAMETRES_MODULES: DefinitionParametre[] = MODULES_REGISTRE.filter(
  (m) => m.desactivable
).map((m) => ({
  cle: cleActivation(m.code),
  libelle: m.libelle,
  description: m.description,
  type: "BOOLEEN" as const,
  categorie: "MODULES" as const,
  // Un module pas encore livré est catalogué mais inactif par défaut.
  defaut: Boolean(m.href),
}));

export const PARAMETRES_PAR_DEFAUT: DefinitionParametre[] = [
  ...PARAMETRES_MODULES,
  ...PARAMETRES_METIER,
];

const CATALOGUE_PAR_CLE = new Map(
  PARAMETRES_PAR_DEFAUT.map((p) => [p.cle, p])
);

/* ------------------------------------------------------------------ */
/* Lecture                                                             */
/* ------------------------------------------------------------------ */

/**
 * Toutes les valeurs surchargées en base, mémoïsées le temps d'une requête
 * (`cache` de React) : la sidebar, le layout et les gardes partagent une
 * seule lecture Mongo.
 */
const chargerSurcharges = cache(async (): Promise<Map<string, unknown>> => {
  try {
    await connectDb();
    const lignes = await ParametreModel.find({}, { cle: 1, valeur: 1 }).lean();
    return new Map(lignes.map((l) => [l.cle, l.valeur]));
  } catch {
    // Base injoignable → on tourne sur les défauts du catalogue.
    return new Map();
  }
});

/** Valeur effective d'un paramètre (base, sinon défaut du catalogue). */
export async function getParametre<T = unknown>(cle: string): Promise<T> {
  const surcharges = await chargerSurcharges();
  if (surcharges.has(cle)) return surcharges.get(cle) as T;
  return CATALOGUE_PAR_CLE.get(cle)?.defaut as T;
}

/** Variante booléenne, tolérante aux valeurs stockées en texte. */
export async function getParametreBooleen(cle: string): Promise<boolean> {
  const v = await getParametre(cle);
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v === "true" || v === "1";
  return Boolean(v);
}

/** Catalogue complet enrichi de la valeur effective — pour l'écran d'admin. */
export async function listerParametres(): Promise<
  (DefinitionParametre & { valeur: unknown; surcharge: boolean })[]
> {
  const surcharges = await chargerSurcharges();
  return PARAMETRES_PAR_DEFAUT.map((p) => ({
    ...p,
    valeur: surcharges.has(p.cle) ? surcharges.get(p.cle) : p.defaut,
    surcharge: surcharges.has(p.cle),
  }));
}

/* ------------------------------------------------------------------ */
/* Activation des modules                                              */
/* ------------------------------------------------------------------ */

/** Un module socle (`desactivable: false`) est toujours actif. */
export async function estModuleActif(code: ModuleCode): Promise<boolean> {
  const def = MODULES_REGISTRE.find((m) => m.code === code);
  if (!def) return false;
  if (!def.desactivable) return true;
  return getParametreBooleen(cleActivation(code));
}

/** Codes des modules actuellement actifs. */
export async function listerModulesActifs(): Promise<ModuleCode[]> {
  const surcharges = await chargerSurcharges();
  return MODULES_REGISTRE.filter((m) => {
    if (!m.desactivable) return true;
    const cle = cleActivation(m.code);
    const v = surcharges.has(cle)
      ? surcharges.get(cle)
      : CATALOGUE_PAR_CLE.get(cle)?.defaut;
    return v === true || v === "true";
  }).map((m) => m.code);
}

/** Registre enrichi de l'état d'activation — pour la sidebar et l'admin. */
export async function listerModulesAvecEtat(): Promise<
  (DefinitionModule & { actif: boolean })[]
> {
  const actifs = new Set(await listerModulesActifs());
  return MODULES_REGISTRE.map((m) => ({ ...m, actif: actifs.has(m.code) }));
}
