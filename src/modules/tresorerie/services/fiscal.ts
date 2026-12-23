/**
 * Fiscalité mensuelle — logique pure, testée.
 *
 * Reprend l'outil « OTMT » (Optima Tax Management Tool) du drive : un classeur
 * par mois, sept feuilles, des formules recopiées à la main. Les règles
 * ci-dessous reproduisent **exactement** ses formules, y compris ses
 * particularités — notamment le timbre fiscal retranché de l'assiette de la
 * retenue à la source (`(TTC − 1) × taux`).
 *
 * ⚠️ Les taux et seuils sont ceux saisis dans l'outil de la JE. Ils relèvent
 * de la législation tunisienne et changent par loi de finances : ils sont
 * regroupés ici, en un seul endroit, pour que le Trésorier puisse les vérifier
 * et les faire évoluer sans toucher au reste.
 */

/** Timbre fiscal par facture, en dinars. */
export const TIMBRE_FISCAL_DT = 1;

/** Taux de TVA de droit commun, en pourcentage. */
export const TAUX_TVA_DEFAUT = 19;

/**
 * Seuil général au-delà duquel une facture fournisseur est soumise à retenue
 * à la source, quel que soit le type de prestataire.
 */
export const SEUIL_RAS_GENERAL_DT = 1000;

export type TypePrestataire = {
  code: string;
  libelle: string;
  /** Taux appliqué, en fraction (0.03 = 3 %). */
  taux: number;
  /**
   * Seuil TTC : le taux s'applique aux montants **égaux ou supérieurs** à ce
   * seuil (« montants égaux ou supérieurs à 1 000 DT TTC », art. 52 du code
   * de l'IRPP et de l'IS). 0 = sans seuil.
   */
  seuil: number;
};

/** Table des taux, reprise de la feuille « Configuration » de l'OTMT. */
export const TYPES_PRESTATAIRE: TypePrestataire[] = [
  {
    code: "HONORAIRES_REEL",
    libelle: "Honoraires (personne morale ou personne physique au régime réel)",
    taux: 0.03,
    seuil: 0,
  },
  { code: "LOCATION_HOTEL", libelle: "Location hôtel", taux: 0.05, seuil: 0 },
  {
    code: "MARCHE_15",
    libelle: "Achat d'au moins 1 000 DT TTC, fournisseur à l'IS de 15 %",
    taux: 0.01,
    seuil: 1000,
  },
  {
    code: "MARCHE_35",
    libelle: "Achat d'au moins 1 000 DT TTC, fournisseur à l'IS de 35 % ou personne physique au réel",
    taux: 0.015,
    seuil: 1000,
  },
  {
    code: "MARCHE_10",
    libelle: "Achat d'au moins 1 000 DT TTC, fournisseur à l'IS de 10 %",
    taux: 0.005,
    seuil: 1000,
  },
  {
    code: "HONORAIRES_FORFAIT",
    libelle: "Honoraires (personne physique au régime forfaitaire)",
    taux: 0.1,
    seuil: 0,
  },
  {
    code: "LOYERS_IMMEUBLES",
    libelle: "Loyers d'immeubles bâtis et non bâtis",
    taux: 0.1,
    seuil: 0,
  },
  {
    code: "SERVICES_SANS_IDENTIFIANT",
    libelle: "Services d'une personne physique sans identifiant fiscal",
    taux: 0.15,
    seuil: 0,
  },
];

export const TYPES_PRESTATAIRE_PAR_CODE = Object.fromEntries(
  TYPES_PRESTATAIRE.map((t) => [t.code, t])
);

/** Arrondi au millime — l'unité de compte en Tunisie. */
export function arrondirMillime(montant: number): number {
  return Math.round(montant * 1000) / 1000;
}

/**
 * Taux de retenue applicable. Renvoie 0 quand le type est inconnu ou quand le
 * montant TTC n'atteint pas le seuil du type. Le seuil est **atteint** à
 * 1 000,000 DT tout juste : la loi vise les montants « égaux ou supérieurs ».
 */
export function tauxRAS(codeType: string | null | undefined, ttc: number): number {
  if (!codeType) return 0;
  const type = TYPES_PRESTATAIRE_PAR_CODE[codeType];
  if (!type) return 0;
  const atteint = type.seuil > 0 ? ttc >= type.seuil : ttc > 0;
  return atteint ? type.taux : 0;
}

/* ------------------------------------------------------------------ */
/* Régime de TVA de la structure                                       */
/* ------------------------------------------------------------------ */

/**
 * Code TVA lu dans le matricule fiscal (7 chiffres, clé, **code TVA**, code
 * catégorie, 3 chiffres — ex. « 1234567X/A/M/000 ») :
 * A assujetti obligatoire, B assujetti par option, P assujetti partiel,
 * N non assujetti. `null` si le matricule est absent ou illisible.
 */
export type CodeTVA = "A" | "B" | "P" | "N";

export function codeTVADuMatricule(matricule: string | null | undefined): CodeTVA | null {
  if (!matricule) return null;
  const m = matricule.toUpperCase().replace(/[\s/.\-]/g, "").match(/^(\d{7})([A-Z])([ABPDN])([A-Z])(\d{3})$/);
  if (!m) return null;
  return m[3] === "D" ? "A" : (m[3] as CodeTVA);
}

export const LIBELLES_CODE_TVA: Record<CodeTVA, string> = {
  A: "Assujetti obligatoire à la TVA",
  B: "Assujetti à la TVA par option",
  P: "Assujetti partiel à la TVA",
  N: "Non assujetti à la TVA",
};

/**
 * Une facture fournisseur est soumise à retenue si elle dépasse le seuil
 * général **ou** si son prestataire relève d'un type configuré.
 */
export function estSoumisRAS(facture: {
  montantTTC: number;
  typePrestataire?: string | null;
}): boolean {
  return (
    facture.montantTTC >= SEUIL_RAS_GENERAL_DT ||
    Boolean(
      facture.typePrestataire &&
        TYPES_PRESTATAIRE_PAR_CODE[facture.typePrestataire]
    )
  );
}

/**
 * Montant de la retenue à la source.
 *
 * L'assiette est le TTC **diminué du timbre fiscal** : le timbre n'est pas une
 * contrepartie du service, il ne doit pas supporter la retenue. C'est la
 * formule `(TTC − 1) × taux` de l'outil d'origine.
 */
export function montantRAS(facture: {
  montantTTC: number;
  typePrestataire?: string | null;
  /** Timbre réellement porté par la facture (0 pour une quittance de loyer). */
  timbreFiscal?: number;
}): number {
  if (!estSoumisRAS(facture)) return 0;
  const taux = tauxRAS(facture.typePrestataire, facture.montantTTC);
  if (taux === 0) return 0;
  const timbre = facture.timbreFiscal ?? TIMBRE_FISCAL_DT;
  return arrondirMillime((facture.montantTTC - timbre) * taux);
}

/* ------------------------------------------------------------------ */
/* Totaux d'un côté et de l'autre                                      */
/* ------------------------------------------------------------------ */

export type FactureEmisePourDeclaration = {
  montantHT: number;
  tauxTVA: number;
  timbreFiscal?: number;
};

export type FactureRecuePourDeclaration = {
  montantHT: number;
  tauxTVA: number;
  timbreFiscal?: number;
  autresTaxes?: number;
  /** Une TVA non récupérable ne vient pas en déduction. */
  tvaDeductible?: boolean;
  /** TVA lue sur la facture (plusieurs taux, partie exonérée) : prime sur le taux. */
  montantTVA?: number | null;
  montantTTC: number;
  typePrestataire?: string | null;
};

export type LigneAgios = { montantHT: number; tauxTVA?: number };

export function tvaDe(montantHT: number, tauxTVA: number): number {
  return arrondirMillime((montantHT * tauxTVA) / 100);
}

export function ttcDe(
  montantHT: number,
  tauxTVA: number,
  timbre = TIMBRE_FISCAL_DT
): number {
  return arrondirMillime(montantHT + tvaDe(montantHT, tauxTVA) + timbre);
}

/**
 * Ce que le client doit réellement sur une facture émise : le TTC du HT non
 * crédité par avoir, **timbre compris**, au millime — le même « net à payer »
 * que le PDF. 0 quand des avoirs l'ont entièrement annulée.
 */
export function netAPayerFacture(f: {
  montantHT: number;
  tauxTVA: number;
  timbreFiscal?: number | null;
  avoirsHT?: number;
}): number {
  const ht = arrondirMillime(Math.max(0, f.montantHT - (f.avoirsHT ?? 0)));
  if (ht <= 0) return 0;
  return arrondirMillime(ht + tvaDe(ht, f.tauxTVA) + (f.timbreFiscal ?? TIMBRE_FISCAL_DT));
}

/** Lignes versées avec la déclaration : retenues sur salaires, FOPROLOS… */
export const LIBELLES_AUTRES_LIGNES = [
  "Retenue à la source sur salaires (IRPP)",
  "Contribution sociale de solidarité (salaires)",
  "FOPROLOS (1 % des salaires bruts)",
  "Taxe de formation professionnelle (TFP)",
  "Autre",
] as const;

export type TotauxCote = {
  totalHT: number;
  totalTVA: number;
  totalTimbres: number;
  totalTTC: number;
  nombre: number;
};

export function totaliserEmises(
  factures: FactureEmisePourDeclaration[]
): TotauxCote {
  let totalHT = 0;
  let totalTVA = 0;
  let totalTimbres = 0;
  for (const f of factures) {
    totalHT += f.montantHT;
    totalTVA += tvaDe(f.montantHT, f.tauxTVA);
    totalTimbres += f.timbreFiscal ?? TIMBRE_FISCAL_DT;
  }
  return {
    totalHT: arrondirMillime(totalHT),
    totalTVA: arrondirMillime(totalTVA),
    totalTimbres: arrondirMillime(totalTimbres),
    totalTTC: arrondirMillime(totalHT + totalTVA + totalTimbres),
    nombre: factures.length,
  };
}

export function totaliserRecues(
  factures: FactureRecuePourDeclaration[]
): TotauxCote & { totalRAS: number } {
  let totalHT = 0;
  let totalTVA = 0;
  let totalTimbres = 0;
  let totalTTC = 0;
  let totalRAS = 0;
  for (const f of factures) {
    totalHT += f.montantHT;
    // Une TVA non récupérable est bien payée au fournisseur mais ne vient pas
    // en déduction de la TVA collectée.
    if (f.tvaDeductible !== false) totalTVA += f.montantTVA ?? tvaDe(f.montantHT, f.tauxTVA);
    totalTimbres += f.timbreFiscal ?? TIMBRE_FISCAL_DT;
    totalTTC += f.montantTTC;
    totalRAS += montantRAS(f);
  }
  return {
    totalHT: arrondirMillime(totalHT),
    totalTVA: arrondirMillime(totalTVA),
    totalTimbres: arrondirMillime(totalTimbres),
    totalTTC: arrondirMillime(totalTTC),
    totalRAS: arrondirMillime(totalRAS),
    nombre: factures.length,
  };
}

export function totaliserAgios(lignes: LigneAgios[]): {
  totalHT: number;
  totalTVA: number;
  totalTTC: number;
} {
  let totalHT = 0;
  let totalTVA = 0;
  for (const l of lignes) {
    totalHT += l.montantHT;
    totalTVA += tvaDe(l.montantHT, l.tauxTVA ?? TAUX_TVA_DEFAUT);
  }
  return {
    totalHT: arrondirMillime(totalHT),
    totalTVA: arrondirMillime(totalTVA),
    totalTTC: arrondirMillime(totalHT + totalTVA),
  };
}

/* ------------------------------------------------------------------ */
/* Déclaration mensuelle                                               */
/* ------------------------------------------------------------------ */

export type NatureTVA = "A_PAYER" | "A_REPORTER" | "NEANT";

export const LIBELLES_NATURE_TVA: Record<NatureTVA, string> = {
  A_PAYER: "TVA à payer",
  A_REPORTER: "TVA à reporter",
  NEANT: "Déclaration néant",
};

export type Declaration = {
  emises: TotauxCote;
  recues: TotauxCote & { totalRAS: number };
  agios: { totalHT: number; totalTVA: number; totalTTC: number };
  /** TVA collectée − TVA déductible (factures + agios), avant report. */
  soldeTVA: number;
  /** Crédit reporté du mois précédent, négatif quand c'est un crédit. */
  reportPrecedent: number;
  /** Solde après imputation du report. */
  soldeApresReport: number;
  nature: NatureTVA;
  tvaAPayer: number;
  /** Crédit à reporter sur le mois suivant (valeur négative ou nulle). */
  tvaAReporter: number;
  /** Retenues sur salaires, FOPROLOS… versées avec la déclaration. */
  autres?: { libelle: string; montant: number }[];
  totalAutres?: number;
  /** Total effectivement dû au Trésor : TVA + timbres + retenues + autres lignes. */
  montantAPayer: number;
  /** Points à vérifier avant de clôturer (non bloquants). */
  alertes: string[];
};

/**
 * Calcule la déclaration du mois.
 *
 * Convention de signe, reprise de l'outil : `reportPrecedent` est le crédit
 * de TVA du mois précédent, donc **négatif**. Le solde après report décide
 * de la nature — positif on paie, négatif on reporte, nul déclaration néant.
 */
export function calculerDeclaration(entrees: {
  facturesEmises: FactureEmisePourDeclaration[];
  facturesRecues: FactureRecuePourDeclaration[];
  agios?: LigneAgios[];
  reportPrecedent?: number;
  /** Code TVA de la structure (matricule fiscal). N : aucune TVA déductible. */
  codeTVA?: CodeTVA | null;
  /** Assujetti partiel (P) : part déductible de la TVA, en % (prorata). */
  prorata?: number | null;
  /** Retenues sur salaires, FOPROLOS… versées avec la déclaration. */
  autresLignes?: { libelle: string; montant: number }[];
}): Declaration {
  const emises = totaliserEmises(entrees.facturesEmises);
  const nonAssujetti = entrees.codeTVA === "N";
  // Un non-assujetti ne récupère aucune TVA : elle reste une charge.
  const recuesBrutes = totaliserRecues(entrees.facturesRecues);
  // Assujetti partiel : la TVA déductible est réduite au prorata.
  const coefficient =
    nonAssujetti ? 0 : entrees.codeTVA === "P" && entrees.prorata != null ? Math.min(100, Math.max(0, entrees.prorata)) / 100 : 1;
  const recues = { ...recuesBrutes, totalTVA: arrondirMillime(recuesBrutes.totalTVA * coefficient) };
  const agiosBruts = totaliserAgios(entrees.agios ?? []);
  const agios = { ...agiosBruts, totalTVA: arrondirMillime(agiosBruts.totalTVA * coefficient) };
  const autres = (entrees.autresLignes ?? []).map((l) => ({ libelle: l.libelle, montant: arrondirMillime(l.montant) }));
  const totalAutres = arrondirMillime(autres.reduce((s, l) => s + l.montant, 0));
  const alertes = alertesDeclaration(entrees.facturesRecues, emises.totalTVA, entrees.codeTVA ?? null).filter(
    // Le prorata saisi : plus besoin de le rappeler.
    (a) => !(entrees.codeTVA === "P" && entrees.prorata != null && /prorata/.test(a))
  );
  const reportPrecedent = arrondirMillime(entrees.reportPrecedent ?? 0);

  const soldeTVA = arrondirMillime(
    emises.totalTVA - (recues.totalTVA + agios.totalTVA)
  );
  const soldeApresReport = arrondirMillime(soldeTVA + reportPrecedent);

  const nature: NatureTVA =
    soldeApresReport > 0 ? "A_PAYER" : soldeApresReport < 0 ? "A_REPORTER" : "NEANT";

  const tvaAPayer = nature === "A_PAYER" ? soldeApresReport : 0;
  const tvaAReporter = nature === "A_REPORTER" ? soldeApresReport : 0;

  return {
    emises,
    recues,
    agios,
    soldeTVA,
    reportPrecedent,
    soldeApresReport,
    nature,
    tvaAPayer,
    tvaAReporter,
    // Le timbre est dû sur les factures émises ; la retenue opérée sur les
    // fournisseurs est reversée par la JE, elle s'ajoute donc au versement.
    autres,
    totalAutres,
    montantAPayer: arrondirMillime(
      tvaAPayer + emises.totalTimbres + recues.totalRAS + totalAutres
    ),
    alertes,
  };
}

/**
 * Ce qui mérite un coup d'œil avant de clôturer — jamais bloquant : la loi a
 * des cas particuliers que l'application ne peut pas deviner.
 */
export function alertesDeclaration(
  facturesRecues: FactureRecuePourDeclaration[],
  tvaCollectee: number,
  codeTVA: CodeTVA | null
): string[] {
  const alertes: string[] = [];
  const sansType = facturesRecues.filter(
    (f) => f.montantTTC >= SEUIL_RAS_GENERAL_DT && !(f.typePrestataire && TYPES_PRESTATAIRE_PAR_CODE[f.typePrestataire])
  ).length;
  if (sansType) {
    alertes.push(
      `${sansType} facture${sansType > 1 ? "s" : ""} reçue${sansType > 1 ? "s" : ""} d'au moins 1 000 DT TTC sans type de prestataire : la retenue à la source n'est pas calculée.`
    );
  }
  if (codeTVA === "N" && tvaCollectee > 0) {
    alertes.push("Structure non assujettie à la TVA (matricule fiscal) mais de la TVA est facturée : elle reste due au Trésor.");
  }
  if (codeTVA === "P") {
    alertes.push("Assujetti partiel : seule la TVA des dépenses liées aux opérations taxables est déductible (prorata). Vérifiez les factures reçues.");
  }
  return alertes;
}

/** Mois précédent au format AAAA-MM. */
export function moisPrecedent(mois: string): string {
  const [annee, m] = mois.split("-").map(Number);
  if (!annee || !m) throw new Error(`Mois invalide : « ${mois} ».`);
  return m === 1
    ? `${annee - 1}-12`
    : `${annee}-${String(m - 1).padStart(2, "0")}`;
}

const NOMS_MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

/** « 2026-02 » → « février 2026 ». */
export function libelleMois(mois: string): string {
  const [annee, m] = mois.split("-").map(Number);
  if (!annee || !m || m < 1 || m > 12) return mois;
  return `${NOMS_MOIS[m - 1]} ${annee}`;
}
