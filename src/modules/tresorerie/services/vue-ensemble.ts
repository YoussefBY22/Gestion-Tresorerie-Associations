import { netAPayerFacture } from "./fiscal";
import {
  soldesParCompte,
  type FluxPourCaisse,
  type MouvementInterne,
} from "./caisse";

/**
 * Vue d'ensemble — les séries qui alimentent le tableau de bord.
 *
 * Logique pure. Rien ici n'invente un chiffre : la courbe de solde est
 * calculée par `soldesParCompte`, **la même fonction** que la feuille de
 * caisse. Deux calculs du même solde finissent toujours par diverger, et le
 * tableau de bord serait alors le seul écran à mentir.
 */

const JOUR = 24 * 60 * 60 * 1000;

function arrondir(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Fin de journée : un solde « au 12 » inclut les opérations du 12. */
function finDeJournee(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export type PointSolde = { date: Date; solde: number };

/**
 * Solde total (caisse + banque) à intervalles réguliers, du début de
 * l'exercice jusqu'à `fin`.
 *
 * Une semaine d'écart entre deux points : assez fin pour qu'un encaissement
 * important se voie, assez large pour qu'un exercice entier tienne en une
 * cinquantaine de points — le graphique reste lisible et léger.
 *
 * Le dernier point tombe toujours sur `fin`, même s'il est à moins d'une
 * semaine du précédent : c'est le solde d'aujourd'hui, celui qu'on regarde.
 */
export function serieSolde(
  initiaux: { caisse: number; banque: number },
  flux: FluxPourCaisse[],
  mouvements: MouvementInterne[],
  debut: Date,
  fin: Date,
  pasJours = 7
): PointSolde[] {
  if (fin < debut) return [];
  const points: PointSolde[] = [];
  const pas = pasJours * JOUR;

  for (let t = debut.getTime(); t < fin.getTime(); t += pas) {
    const d = finDeJournee(new Date(t));
    points.push({ date: d, solde: soldesParCompte(initiaux, flux, mouvements, d).total });
  }
  const derniere = finDeJournee(fin);
  points.push({
    date: derniere,
    solde: soldesParCompte(initiaux, flux, mouvements, derniere).total,
  });
  return points;
}

export type FluxMois = {
  /** `AAAA-MM`. Le libellé se forme à l'affichage, pas ici. */
  mois: string;
  entrees: number;
  sorties: number;
};

function cleMois(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Entrées et sorties par mois, de `debut` à `fin` inclus.
 *
 * Les mois sans opération **restent dans la série**, à zéro : un mois absent
 * se lit comme un oubli de saisie, un mois à zéro comme un mois calme.
 */
export function fluxParMois(
  flux: { type: "ENCAISSEMENT" | "DECAISSEMENT"; montant: number; date: Date }[],
  debut: Date,
  fin: Date
): FluxMois[] {
  if (fin < debut) return [];
  const parMois = new Map<string, FluxMois>();
  const curseur = new Date(debut.getFullYear(), debut.getMonth(), 1);
  const dernier = new Date(fin.getFullYear(), fin.getMonth(), 1);
  while (curseur <= dernier) {
    const cle = cleMois(curseur);
    parMois.set(cle, { mois: cle, entrees: 0, sorties: 0 });
    curseur.setMonth(curseur.getMonth() + 1);
  }

  for (const f of flux) {
    const ligne = parMois.get(cleMois(f.date));
    if (!ligne) continue; // hors de la fenêtre affichée
    if (f.type === "ENCAISSEMENT") ligne.entrees += f.montant;
    else ligne.sorties += f.montant;
  }

  return [...parMois.values()].map((l) => ({
    mois: l.mois,
    entrees: arrondir(l.entrees),
    sorties: arrondir(l.sorties),
  }));
}

export type Variation = {
  /** Écart en dinars entre le solde de référence et le solde actuel. */
  valeur: number;
  /** Écart relatif, ou `null` quand le solde de référence est nul ou négatif. */
  pourcentage: number | null;
};

/**
 * Comment le solde a bougé depuis une date.
 *
 * Le pourcentage n'est donné que sur une base positive : « +300 % » depuis un
 * solde de 2 DT, ou un pourcentage calculé sur un découvert, ne disent rien
 * d'utile et font peur pour rien. On garde alors l'écart en dinars seul.
 */
export function variationDepuis(serie: PointSolde[], depuis: Date): Variation | null {
  if (serie.length < 2) return null;
  const actuel = serie[serie.length - 1].solde;
  // Le dernier point qui ne dépasse pas la date de référence.
  let reference: PointSolde | null = null;
  for (const p of serie) {
    if (p.date <= finDeJournee(depuis)) reference = p;
  }
  if (!reference) reference = serie[0];
  const valeur = arrondir(actuel - reference.solde);
  const pourcentage =
    reference.solde > 0 ? Math.round((valeur / reference.solde) * 1000) / 10 : null;
  return { valeur, pourcentage };
}

export type FactureAEncaisser = {
  id: string;
  numero: string;
  client: string;
  montantTTC: number;
  echeance: Date;
  /** Jours de retard ; 0 si l'échéance n'est pas passée. */
  joursRetard: number;
};

/**
 * Factures émises et non encaissées, dans l'ordre où il faut s'en occuper :
 * d'abord les retards, du plus ancien au plus récent, puis les échéances à
 * venir, de la plus proche à la plus lointaine.
 */
export function facturesAEncaisser(
  factures: {
    id: string;
    numero: string;
    client: string;
    montantHT: number;
    tauxTVA: number;
    timbreFiscal?: number | null;
    /** Somme HT des avoirs émis sur la facture. */
    avoirsHT?: number;
    statut: string;
    echeance: Date;
  }[],
  aujourdhui: Date
): FactureAEncaisser[] {
  const debutDuJour = new Date(
    aujourdhui.getFullYear(),
    aujourdhui.getMonth(),
    aujourdhui.getDate()
  ).getTime();

  return factures
    .filter((f) => f.statut === "EMISE")
    .map((f) => {
      const echeance = new Date(
        f.echeance.getFullYear(),
        f.echeance.getMonth(),
        f.echeance.getDate()
      ).getTime();
      return {
        id: f.id,
        numero: f.numero,
        client: f.client,
        // Même formule que l'écran Factures et le PDF : net à payer.
        montantTTC: netAPayerFacture(f),
        echeance: f.echeance,
        joursRetard: Math.max(0, Math.round((debutDuJour - echeance) / JOUR)),
      };
    })
    // Entièrement créditée par avoir : plus rien à encaisser.
    .filter((f) => f.montantTTC > 0)
    .sort((a, b) => {
      if (a.joursRetard !== b.joursRetard) return b.joursRetard - a.joursRetard;
      return a.echeance.getTime() - b.echeance.getTime();
    });
}
