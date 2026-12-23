/**
 * Lecture d'un relevé bancaire à partir de la **position des mots** — logique
 * pure, testée.
 *
 * En Tunisie, le relevé (ou « extrait ») de compte arrive en PDF ou en papier,
 * rarement en CSV. Qu'ils viennent du texte d'un PDF (pdf.js) ou d'une photo
 * (OCR), on obtient des mots avec leur position ; c'est assez pour retrouver
 * le tableau : la ligne d'en-tête donne les colonnes Débit et Crédit, chaque
 * ligne qui commence par une date est une opération, et un montant se range
 * dans la colonne dont il est le plus proche.
 *
 * Formats vus : BIAT (« 01 02 », année prise dans l'en-tête), STB
 * (« 03/05/2021 »), Amen Bank (un code d'opération avant la date). Les
 * montants s'écrivent « 2.361,625 », « 5 529,940 » ou « 0,380 ».
 */
import type { LigneReleve } from "./rapprochement";

/** Un mot et sa boîte : x, y du coin haut-gauche, largeur l, hauteur h. */
export type Mot = { texte: string; x: number; y: number; l: number; h: number; incertain?: boolean };

type Ligne = { y: number; mots: Mot[] };

const normal = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function mediane(v: number[]): number {
  if (!v.length) return 0;
  const t = [...v].sort((a, b) => a - b);
  return t[Math.floor(t.length / 2)];
}

/** Regroupe les mots en lignes (même hauteur à une demi-ligne près). */
export function regrouperLignes(mots: Mot[]): Ligne[] {
  const tries = mots.filter((m) => m.texte.trim()).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const hMed = mediane(tries.map((m) => m.h)) || 10;
  const lignes: Ligne[] = [];
  for (const m of tries) {
    const centre = m.y + m.h / 2;
    const derniere = lignes.at(-1);
    if (derniere && Math.abs(derniere.y - centre) <= hMed * 0.55) {
      derniere.mots.push(m);
      derniere.y = (derniere.y * (derniere.mots.length - 1) + centre) / derniere.mots.length;
    } else lignes.push({ y: centre, mots: [m] });
  }
  for (const l of lignes) l.mots.sort((a, b) => a.x - b.x);
  return lignes;
}

/* ------------------------------------------------------------------ */
/* Montants et dates                                                   */
/* ------------------------------------------------------------------ */

/** « 2.361,625 », « 5529,940 », « 0,380 » → nombre ; sinon null. */
export function lireMontantReleve(brut: string): number | null {
  const t = brut.replace(/\s|\u00a0/g, "").replace(/[^\d.,-]/g, "");
  if (!/^-?\d[\d.,]*[.,]\d{3}$/.test(t)) return null;
  const decimal = t.length - 4;
  const entier = t.slice(0, decimal).replace(/[.,]/g, "");
  const n = Number(`${entier}.${t.slice(decimal + 1)}`);
  return Number.isFinite(n) ? n : null;
}

const estMontant = (s: string) => lireMontantReleve(s) !== null;

/** Lettres que l'OCR confond avec des chiffres (« S 529,940 » pour 5 529,940). */
const chiffreOcr = (t: string) => t.replace(/[Ss]/g, "5").replace(/[Oo]/g, "0").replace(/[lI|]/g, "1").replace(/B/g, "8");

/** Fusionne « 5 » + « 529,940 » (séparateur de milliers lu comme espace). */
function fusionnerMilliers(mots: Mot[]): Mot[] {
  const res: Mot[] = [];
  for (const m of mots) {
    const prec = res.at(-1);
    if (prec && /^[\dSsOolI|B]{1,3}$/.test(prec.texte) && /^\d{3}([.\s]\d{3})*[.,]\d{3}$/.test(m.texte)) {
      prec.texte = chiffreOcr(prec.texte);
    }
    if (
      prec &&
      /^\d{1,3}$/.test(prec.texte) &&
      /^\d{3}([.\s]\d{3})*[.,]\d{3}$/.test(m.texte) &&
      m.x - (prec.x + prec.l) < Math.max(prec.h, m.h) * 0.9
    ) {
      res[res.length - 1] = { ...prec, texte: `${prec.texte}${m.texte}`, l: m.x + m.l - prec.x };
    } else if (
      prec &&
      /^\d{1,3}([.]\d{3})+$/.test(prec.texte) &&
      /^\d{3}$/.test(m.texte) &&
      m.x - (prec.x + prec.l) < Math.max(prec.h, m.h) * 0.9
    ) {
      // « 10.000 000 » : l'espace avant les décimales a remplacé la virgule.
      res[res.length - 1] = { ...prec, texte: `${prec.texte},${m.texte}`, l: m.x + m.l - prec.x };
    } else res.push({ ...m });
  }
  return res;
}

type DateLue = { j: number; m: number; a: number | null; nbMots: number };

/** Date en tête de ligne : « 03/05/2021 », « 03-05-21 », « 01 02 », « 01022024 ». */
function dateEnTete(mots: Mot[]): { date: DateLue; index: number } | null {
  for (let i = 0; i < Math.min(mots.length, 3); i++) {
    const t = mots[i].texte;
    let m = t.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?$/);
    if (m) return { date: { j: +m[1], m: +m[2], a: m[3] ? an(+m[3]) : null, nbMots: 1 }, index: i };
    // OCR : une barre manquante (« 0805/2021 », « 08/052021 »).
    m = t.match(/^(\d{2})(\d{2})[/.\-]((?:19|20)\d{2})$/) ?? t.match(/^(\d{2})[/.\-](\d{2})((?:19|20)\d{2})$/);
    if (m) return { date: { j: +m[1], m: +m[2], a: +m[3], nbMots: 1 }, index: i };
    m = t.match(/^(\d{2})(\d{2})((?:19|20)\d{2})$/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return { date: { j: +m[1], m: +m[2], a: +m[3], nbMots: 1 }, index: i };
    // « 0102 » : jour et mois collés par l'OCR, seulement en début de ligne.
    m = i === 0 ? t.match(/^(\d{2})(\d{2})$/) : null;
    if (m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) {
      return { date: { j: +m[1], m: +m[2], a: null, nbMots: 1 }, index: 0 };
    }
    // « 01 02 » : jour et mois en deux mots, seulement en début de ligne.
    if (i === 0 && /^\d{2}$/.test(t) && /^\d{2}$/.test(mots[1]?.texte ?? "")) {
      return { date: { j: +t, m: +mots[1].texte, a: null, nbMots: 2 }, index: 0 };
    }
  }
  return null;
}

const an = (a: number) => (a < 100 ? 2000 + a : a);
const valide = (d: DateLue) => d.j >= 1 && d.j <= 31 && d.m >= 1 && d.m <= 12;
/** Date de valeur ou d'opération (un numéro de référence à 8 chiffres n'en est pas une). */
function estDate(t: string): boolean {
  if (/^\d{1,2}[/.\-]\d{1,2}([/.\-]\d{2,4})?$/.test(t)) return true;
  if (/^\d{4}[/.\-](19|20)\d{2}$/.test(t) || /^\d{2}[/.\-]\d{2}(19|20)\d{2}$/.test(t)) return true;
  const m = t.match(/^(\d{2})(\d{2})((?:19|20)\d{2})$/);
  return Boolean(m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12);
}

/** Dernière date complète du document : la fin de la période du relevé. */
function finDePeriode(lignes: Ligne[]): Date | null {
  let fin: Date | null = null;
  for (const l of lignes) {
    const t = l.mots.map((m) => m.texte);
    for (let i = 0; i < t.length; i++) {
      let d: [number, number, number] | null = null;
      let m = t[i].match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
      if (m) d = [+m[1], +m[2], +m[3]];
      else if ((m = t[i].match(/^(\d{2})(\d{2})(20\d{2})$/))) d = [+m[1], +m[2], +m[3]];
      else if (/^\d{2}$/.test(t[i]) && /^\d{2}$/.test(t[i + 1] ?? "") && /^20\d{2}$/.test(t[i + 2] ?? "")) {
        d = [+t[i], +t[i + 1], +t[i + 2]];
      }
      if (d && d[1] >= 1 && d[1] <= 12 && d[0] >= 1 && d[0] <= 31) {
        const date = new Date(Date.UTC(d[2], d[1] - 1, d[0]));
        if (!fin || date > fin) fin = date;
      }
    }
  }
  return fin;
}

/** Distance d'édition au plus 1 (et pluriel accepté). */
function proche(mot: string, cible: string): boolean {
  const a = mot.replace(/s$/, "");
  if (a === cible) return true;
  if (Math.abs(a.length - cible.length) > 1) return false;
  let i = 0;
  let j = 0;
  let ecarts = 0;
  while (i < a.length && j < cible.length) {
    if (a[i] === cible[j]) {
      i++;
      j++;
      continue;
    }
    if (++ecarts > 1) return false;
    if (a.length > cible.length) i++;
    else if (a.length < cible.length) j++;
    else {
      i++;
      j++;
    }
  }
  return ecarts + (a.length - i) + (cible.length - j) <= 1;
}

/* ------------------------------------------------------------------ */
/* Colonnes                                                            */
/* ------------------------------------------------------------------ */

type Colonnes = { debit: number; credit: number; solde: number | null; debutDebit: number };

const centre = (m: Mot) => m.x + m.l / 2;

/** Repère la ligne d'en-tête (Date … Débit … Crédit) et le centre des colonnes. */
function lireEnTete(l: Ligne): Colonnes | null {
  const mots = l.mots.map((m) => ({ m, n: normal(m.texte).replace(/[^a-z0-9]/g, "") }));
  // L'OCR lit « CREOIT » ou « DEB1T » : une lettre d'écart est tolérée.
  const debit = mots.find((x) => proche(x.n, "debit"));
  const credit = mots.find((x) => proche(x.n, "credit") && x !== debit);
  const date = mots.some((x) => x.n.startsWith("date") || proche(x.n, "date"));
  if (!debit || !credit || !date) return null;
  const solde = mots.find((x) => proche(x.n, "solde") && centre(x.m) > centre(credit.m));
  return {
    debit: centre(debit.m),
    credit: centre(credit.m),
    solde: solde ? centre(solde.m) : null,
    debutDebit: debit.m.x,
  };
}

/* ------------------------------------------------------------------ */
/* Lecture                                                             */
/* ------------------------------------------------------------------ */

export type ReleveLu = {
  lignes: LigneReleve[];
  /** Fin de période lue dans le document (AAAA-MM-JJ), si trouvée. */
  fin: string | null;
  /** false si aucun en-tête Débit / Crédit n'a été trouvé. */
  enTete: boolean;
  soldeInitial: number | null;
  soldeFinal: number | null;
  /** Solde initial + opérations − solde final ; null si non vérifiable. */
  ecart: number | null;
  /** Colonnes déduites des montants, faute d'en-tête lisible. */
  colonnesDeduites: boolean;
};

const ARRET = /^(totaux?|total|nouveau solde|solde a nouveau|solde au|le solde|solde final)/;

/** Réparations OCR d'un mot situé dans les colonnes de montants. */
function reparerMontant(m: Mot) {
  // « 2.113,98. », « 3.624,00d » : caractère parasite en fin de montant.
  if (/^[\d.,\s]+[^\d\s]+$/.test(m.texte) && /\d[.,]\d/.test(m.texte)) m.texte = m.texte.replace(/[^\d]+$/, "");
  // « s0,000 » : lettre prise pour un chiffre.
  if (/^[\dSsOoIl|B][\dSsOoIl|B.,]*[.,]\d{3}$/.test(m.texte)) m.texte = chiffreOcr(m.texte);
  // « 1722311 », « 3.969789 » : virgule perdue — un relevé tunisien a toujours
  // trois décimales. (« 1.512,56 », tronqué, n'est pas deviné : le contrôle
  // des soldes le signalera.)
  if (!estMontant(m.texte) && /^\d[\d.]*\d$/.test(m.texte)) {
    const chiffres = m.texte.replace(/\./g, "");
    if (chiffres.length >= 4) m.texte = `${chiffres.slice(0, -3)},${chiffres.slice(-3)}`;
  }
  // « 0,71 », « 440,00 » : la dernière décimale mangée par le trait de la
  // colonne. Gardé, mais marqué à vérifier (le millime manque peut-être).
  if (/^\d[\d.\s]*,\d{2}$/.test(m.texte)) {
    m.texte = `${m.texte}0`;
    m.incertain = true;
  }
}

const ponctuation = (t: string) => /^[|\-—_:;.,()[\]]+$/.test(t);

/**
 * Sans en-tête lisible (couleur, arabe, photo floue) : les colonnes se
 * déduisent des montants eux-mêmes. Sur les lignes datées, les montants
 * s'alignent en colonnes ; la plus à gauche est le débit, la suivante le
 * crédit, une troisième le solde (ordre de tous les relevés tunisiens vus).
 */
function colonnesDeduites(pages: Ligne[][]): Colonnes | null {
  const points: { c: number; x: number }[] = [];
  const hauteurs: number[] = [];
  for (const page of pages) {
    for (const ligne of page) {
      const mots = fusionnerMilliers(ligne.mots);
      const tete = dateEnTete(mots);
      if (!tete || !valide(tete.date)) continue;
      for (const m of mots.slice(tete.index + tete.date.nbMots)) {
        const t = /^[\dSsOoIl|B][\dSsOoIl|B.,]*[.,]\d{3}$/.test(m.texte) ? chiffreOcr(m.texte) : m.texte;
        if (estMontant(t)) {
          points.push({ c: centre(m), x: m.x });
          hauteurs.push(m.h);
        }
      }
    }
  }
  if (points.length < 2) return null;
  points.sort((a, b) => a.c - b.c);
  const ecart = (mediane(hauteurs) || 10) * 4;
  const groupes: { c: number; x: number }[][] = [[points[0]]];
  for (const p of points.slice(1)) {
    if (p.c - groupes.at(-1)!.at(-1)!.c > ecart) groupes.push([p]);
    else groupes.at(-1)!.push(p);
  }
  const colonnes = groupes.filter((g) => g.length >= 2);
  if (colonnes.length < 2) return null;
  const moy = (g: { c: number }[]) => g.reduce((s, p) => s + p.c, 0) / g.length;
  return {
    debit: moy(colonnes[0]),
    credit: moy(colonnes[1]),
    solde: colonnes[2] ? moy(colonnes[2]) : null,
    debutDebit: Math.min(...colonnes[0].map((p) => p.x)) - (mediane(hauteurs) || 10),
  };
}

type Parcours = Omit<ReleveLu, "fin" | "ecart" | "colonnesDeduites">;

function parcourir(toutes: Ligne[][], fin: Date | null, depart: Colonnes | null): Parcours {
  const lignes: LigneReleve[] = [];
  let colonnes: Colonnes | null = depart;
  let enTete = false;
  let soldeInitial: number | null = null;
  let soldeFinal: number | null = null;

  for (const page of toutes) {
    let dansTableau = false;
    let arretee = false;
    let derniereY = 0;
    let debutLibelleX = 0;
    const hMed = mediane(page.flatMap((l) => l.mots.map((m) => m.h))) || 10;
    for (const ligne of page) {
      const lue = lireEnTete(ligne);
      if (lue) {
        colonnes = lue;
        enTete = true;
        dansTableau = true;
        continue;
      }
      if (!colonnes || arretee) continue;
      const cols: Colonnes = colonnes;
      const mots = fusionnerMilliers(ligne.mots);
      const texte = normal(mots.map((m) => m.texte).join(" ")).trim();
      const zoneMontants = cols.debutDebit - (cols.credit - cols.debit) / 2;
      for (const m of mots) if (centre(m) > zoneMontants) reparerMontant(m);

      const estSolde = texte.split(/\s+/).some((w) => proche(w.replace(/[^a-z]/g, ""), "solde"));
      if (estSolde || /totaux?\b|report/.test(texte)) {
        // Soldes de début et de fin : de quoi contrôler la lecture.
        if (estSolde && !/totaux?\b/.test(texte)) {
          const solde = mots.filter((m) => centre(m) > zoneMontants && estMontant(m.texte)).at(-1);
          if (solde) {
            const v = lireMontantReleve(solde.texte)!;
            const signe = Math.abs(centre(solde) - cols.debit) < Math.abs(centre(solde) - cols.credit) ? -1 : 1;
            if (lignes.length === 0 && soldeInitial === null) soldeInitial = signe * v;
            else if (lignes.length) soldeFinal = signe * v;
          }
        }
        // Ancien solde, totaux, solde à nouveau : jamais une opération ; la
        // fin du tableau arrête la lecture de la page.
        if (dansTableau && lignes.length && (ARRET.test(texte.replace(/^\W+/, "")) || /nouveau/.test(texte))) arretee = true;
        continue;
      }
      const tete = dateEnTete(mots);
      const montants = mots.filter((m) => estMontant(m.texte) && centre(m) > zoneMontants);
      if (!tete || !valide(tete.date) || montants.length === 0) {
        // Suite d'un libellé sur deux lignes : on l'accroche à l'opération
        // précédente si la ligne suit de près et ne porte ni date ni montant.
        const precedente = lignes.at(-1);
        // Alignée sous le libellé précédent, et courte : sinon c'est le pied de page.
        const premier = mots.find((m) => !ponctuation(m.texte));
        const alignee = premier !== undefined && Math.abs(premier.x - debutLibelleX) < hMed * 3 && mots.length <= 6;
        if (dansTableau && precedente && !tete && montants.length === 0 && alignee && ligne.y - derniereY < hMed * 2.2) {
          const suite = mots
            .filter((m) => centre(m) < cols.debutDebit && !estDate(m.texte) && !ponctuation(m.texte))
            .map((m) => m.texte)
            .join(" ");
          if (suite && suite.length < 60) precedente.libelle = `${precedente.libelle} ${suite}`.trim();
          derniereY = ligne.y;
        }
        continue;
      }
      // Le montant d'opération : débit ou crédit selon la colonne la plus
      // proche ; une valeur dans la colonne Solde est ignorée.
      let montant: number | null = null;
      let incertain = false;
      for (const m of montants) {
        const c = centre(m);
        const dDebit = Math.abs(c - cols.debit);
        const dCredit = Math.abs(c - cols.credit);
        const dSolde = cols.solde === null ? Infinity : Math.abs(c - cols.solde);
        if (dSolde < dDebit && dSolde < dCredit) continue;
        const v = lireMontantReleve(m.texte)!;
        montant = dCredit < dDebit ? v : -v;
        incertain = Boolean(m.incertain);
        break;
      }
      if (montant === null || montant === 0) continue;

      const libelle = mots
        .slice(tete.index + tete.date.nbMots)
        .filter((m) => !estMontant(m.texte) && !estDate(m.texte) && !ponctuation(m.texte) && centre(m) < cols.debutDebit)
        .map((m) => m.texte)
        .join(" ")
        .replace(/\s{2,}/g, " ")
        .trim();

      let annee = tete.date.a;
      if (annee === null) {
        const finAn = fin ? fin.getUTCFullYear() : new Date().getFullYear();
        const finMois = fin ? fin.getUTCMonth() + 1 : 12;
        annee = tete.date.m > finMois ? finAn - 1 : finAn;
      }
      const date = `${annee}-${String(tete.date.m).padStart(2, "0")}-${String(tete.date.j).padStart(2, "0")}`;
      lignes.push({ date, libelle, montant: Math.round(montant * 1000) / 1000, ...(incertain ? { incertain: true } : {}) });
      dansTableau = true;
      derniereY = ligne.y;
      debutLibelleX = mots.slice(tete.index + tete.date.nbMots).find((m) => !ponctuation(m.texte))?.x ?? 0;
    }
  }
  return { lignes, enTete, soldeInitial, soldeFinal };
}

/**
 * Lit les opérations d'un relevé, page par page. Les colonnes d'une page
 * sans en-tête sont celles de la page précédente ; sans aucun en-tête
 * lisible, elles se déduisent de l'alignement des montants.
 */
export function lireReleveMisEnPage(pages: Mot[][]): ReleveLu {
  const toutes = pages.map(regrouperLignes);
  const fin = finDePeriode(toutes.flat());
  let r = parcourir(toutes, fin, null);
  let deduites = false;
  if (!r.enTete) {
    const colonnes = colonnesDeduites(toutes);
    if (colonnes) {
      r = parcourir(toutes, fin, colonnes);
      deduites = true;
    }
  }
  // Solde initial + mouvements = solde final ? Un écart trahit un montant
  // mal lu (photo floue) ou une ligne manquée.
  const ecart =
    r.soldeInitial !== null && r.soldeFinal !== null
      ? Math.round((r.soldeInitial + r.lignes.reduce((s, l) => s + l.montant, 0) - r.soldeFinal) * 1000) / 1000 || 0
      : null;
  return { ...r, enTete: r.enTete || deduites, colonnesDeduites: deduites, fin: fin ? fin.toISOString().slice(0, 10) : null, ecart };
}
