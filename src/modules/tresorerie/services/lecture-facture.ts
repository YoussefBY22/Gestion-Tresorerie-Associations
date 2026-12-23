/**
 * Lecture d'une facture fournisseur à partir de son texte (OCR) — logique
 * pure, testée.
 *
 * Le texte vient de la reconnaissance optique faite dans le navigateur : il
 * est imparfait (espaces en trop, « O » pour « 0 », virgules ou points). On
 * n'en tire que ce qui se reconnaît sûrement, et la personne vérifie avant
 * d'enregistrer : un champ laissé vide vaut mieux qu'un montant inventé.
 */

import { reconnaitreNom } from "./assistant";

export type FactureLue = {
  fournisseur?: string;
  matriculeFiscal?: string;
  reference?: string;
  /** AAAA-MM-JJ */
  date?: string;
  montantHT?: number;
  tva?: number;
  tauxTVA?: number;
  timbreFiscal?: number;
  totalTTC?: number;
};

/** « 1 234,560 » / « 1.234,560 » / « 1234.56 » → 1234.56 */
export function lireMontant(brut: string): number | undefined {
  let t = brut.replace(/\s|DT|TND|dinars?/gi, "").replace(/[oO]/g, "0");
  if (!/\d/.test(t)) return undefined;
  const virgule = t.lastIndexOf(",");
  const point = t.lastIndexOf(".");
  if (virgule > point) t = t.replace(/\./g, "").replace(",", ".");
  else if (point > virgule && virgule >= 0) t = t.replace(/,/g, "");
  // « 1.234 » sans autre séparateur : en Tunisie, 3 décimales (millimes).
  const n = Number(t.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : undefined;
}

/**
 * Le montant d'une ligne repérée par son libellé : le **dernier** nombre de
 * la ligne. Sur une facture, le libellé est à gauche et le montant aligné à
 * droite, souvent après un taux (« TVA 19 %   22,800 ») ou une grande
 * marge d'espaces.
 */
function montantApres(texte: string, libelles: string[]): number | undefined {
  const lignes = texte.split(/\n/);
  for (const libelle of libelles) {
    const re = new RegExp(libelle, "i");
    const ligne = lignes.find((l) => re.test(l));
    if (!ligne) continue;
    // « O » lu pour « 0 » entre deux chiffres.
    const apres = ligne.slice(ligne.search(re)).replace(/(?<=\d)[oO]|[oO](?=\d)/g, "0");
    // Une espace ne sépare des milliers que devant un groupe de 3 chiffres :
    // « 195 22,325 » est un taux mal lu puis la TVA, pas 19 522,325.
    const nombres = apres
      .match(/\d{1,3}(?:[ .\u00a0]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g)
      ?.filter((n) => !/^\d{1,2}$/.test(n.trim()) || apres.trim().endsWith(n));
    const dernier = nombres?.[nombres.length - 1];
    const v = dernier ? lireMontant(dernier) : undefined;
    if (v !== undefined) return v;
  }
  return undefined;
}

/** Matricule fiscal tunisien : 7 chiffres + clé, puis code TVA / catégorie / établissement. */
export function lireMatricule(texte: string): string | undefined {
  const m = texte.match(/\b(\d{7}\s?[A-Z])\s?[/\- ]\s?([A-Z])\s?[/\- ]\s?([A-Z])\s?[/\- ]\s?(\d{3})\b/i);
  if (!m) return undefined;
  return `${m[1].replace(/\s/g, "")}/${m[2]}/${m[3]}/${m[4]}`.toUpperCase();
}

const MOIS_LETTRES = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

export function lireDate(texte: string): string | undefined {
  // « Le 6 janvier 2026 » : mois en toutes lettres.
  const l = texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/\b(\d{1,2})(?:er)?\s+([a-z]{3,9})\.?\s+(20\d{2})\b/);
  if (l) {
    const mo = MOIS_LETTRES.findIndex((n) => n === l[2] || (l[2].length >= 4 && n.startsWith(l[2])));
    if (mo >= 0 && +l[1] >= 1 && +l[1] <= 31) return `${l[3]}-${String(mo + 1).padStart(2, "0")}-${String(+l[1]).padStart(2, "0")}`;
  }
  const m = texte.match(/\b(\d{1,2})\s?[/.\-]\s?(\d{1,2})\s?[/.\-]\s?(\d{4}|\d{2})\b/);
  if (!m) return undefined;
  const j = Number(m[1]);
  const mo = Number(m[2]);
  let a = Number(m[3]);
  if (a < 100) a += 2000;
  if (j < 1 || j > 31 || mo < 1 || mo > 12) return undefined;
  return `${a}-${String(mo).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
}

export function lireReference(texte: string): string | undefined {
  const m = texte.match(/facture\s*(?:n[°ºo]\.?|num[ée]ro|no\.?|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-/.]{1,24})/i);
  if (m) return m[1].replace(/[.]$/, "");
  // « Facture N° » mal lu : un numéro au format usuel (« C26/022946 »,
  // « FA-2026-1203 ») dans le haut de la facture.
  const haut = texte.split(/\n/).slice(0, 12).join("\n");
  const r = haut.match(/\b([A-Z]{1,3}[-/]?\d{2,4}[-/]\d{3,8})\b/);
  return r?.[1];
}

/* ------------------------------------------------------------------ */
/* Montant en toutes lettres (« Arrêtée la présente facture à la somme */
/* de … »), mention obligatoire en Tunisie : une seconde source du total */
/* ------------------------------------------------------------------ */

const NOMBRES: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
  dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
};
// Confusions OCR fréquentes sur ces mots (« OIX » pour DIX…).
const CORRECTIONS: Record<string, string> = { oix: "dix", olx: "dix", dlx: "dix", cinguante: "cinquante", vinqt: "vingt", vingi: "vingt" };

function valeurEnLettres(mots: string[]): number | null {
  let total = 0;
  let courant = 0;
  let lu = false;
  for (const brut of mots) {
    const m = CORRECTIONS[brut] ?? brut;
    if (m === "et" || m === "") continue;
    if (m in NOMBRES) {
      const v = NOMBRES[m];
      // « quatre-vingt » : 4 puis 20 → 80.
      if (v === 20 && courant % 100 === 4) courant += 76;
      else courant += v;
      lu = true;
    } else if (m === "cent" || m === "cents") {
      courant = (courant % 100 || 1) * 100 + Math.floor(courant / 100) * 100;
      lu = true;
    } else if (m === "mille") {
      total += (courant || 1) * 1000;
      courant = 0;
      lu = true;
    } else if (m === "million" || m === "millions") {
      total += (courant || 1) * 1_000_000;
      courant = 0;
      lu = true;
    } else return null; // mot inconnu : pas de devinette
  }
  return lu ? total + courant : null;
}

/** « DEUX MILLE … DINARS HUIT CENT VINGT CINQ MILLIMES » → 2490.825 */
export function montantEnLettres(texte: string): number | undefined {
  const t = texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/-/g, " ");
  const m = t.match(/somme\s+de\s*:?\s*([a-z\s]+?)\s+dinars?\b(?:\s*(?:et\s+)?([a-z\s]+?)\s+millimes?\b)?/);
  if (!m) return undefined;
  const dinars = valeurEnLettres(m[1].trim().split(/\s+/));
  if (dinars === null) return undefined;
  const millimes = m[2] ? valeurEnLettres(m[2].trim().split(/\s+/)) : 0;
  if (millimes === null || millimes > 999) return undefined;
  return Math.round((dinars + millimes / 1000) * 1000) / 1000;
}

/** Le nom du fournisseur : la première ligne parlante de l'en-tête. */
export function lireFournisseur(texte: string): string | undefined {
  const lignes = texte
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);
  // « Factu », « acture » : fragments du mot « Facture » mal lu.
  const ignorer = /factu|acture|devis|date|client|tél|tel\.|fax|adresse|matricule|code|page|^\d|www\.|@/i;
  // Bruit d'OCR (« Focsrste_cmamns ») : soulignés, ou mots sans voyelles.
  const bruit = (l: string) =>
    /_/.test(l) || l.split(/\s+/).filter((w) => w.length >= 4).some((w) => !/[aeiouyàâéèêëîïôûü]/i.test(w));
  // Sur une photo, la « première ligne parlante » est trop souvent du bruit :
  // on ne propose qu'un nom qui porte une forme d'entreprise.
  const forme = /\b(s\.?\s?a\.?\s?r\.?\s?l|s\.?\s?u\.?\s?a\.?\s?r\.?\s?l|s\.?\s?a|st[eé]|soci[eé]t[eé]|ets|[eé]tablissements?|entreprise|imprimerie|cabinet|agence|librairie|group(?:e)?)\b/i;
  const ligne = lignes
    .slice(0, 8)
    .find((l) => !ignorer.test(l) && /[A-Za-zÀ-ÿ]{3}/.test(l) && !bruit(l) && forme.test(l));
  // Le bord du papier ou une ombre se lisent souvent « | », « _ » ou « — ».
  return ligne
    ?.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9.)]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, 120);
}

/**
 * Fournisseur déjà connu (registre, factures passées) cité dans le texte,
 * même déformé par l'OCR : mieux qu'une ligne d'en-tête devinée.
 */
export function fournisseurConnu(texte: string, connus: string[]): string | undefined {
  return reconnaitreNom(texte, connus) ?? undefined;
}

export function analyserFacture(texte: string, connus: string[] = []): FactureLue {
  let ht = montantApres(texte, ["total\\s*h\\.?\\s*t\\.?", "montant\\s*h\\.?\\s*t\\.?", "\\bh\\.?t\\.?\\b"]);
  let ttc = montantApres(texte, ["net\\s*[àa]\\s*payer", "total\\s*t\\.?t\\.?c\\.?", "montant\\s*t\\.?t\\.?c\\.?"]);
  // Le total en lettres tranche : « 2490825 » (virgule perdue) devient
  // 2 490,825 s'il le confirme ; à défaut, c'est lui qui fait foi.
  const enLettres = montantEnLettres(texte);
  if (enLettres !== undefined) {
    if (ttc === undefined || (Math.abs(ttc - enLettres) > 0.0005 && Math.abs(ttc / 1000 - enLettres) < 0.0005)) ttc = enLettres;
    else if (Math.abs(ttc - enLettres) > 0.0005) ttc = enLettres;
  }
  const timbre = montantApres(texte, ["timbre(?:\\s*fiscal)?"]);
  // « TVA/Prestation… » se lit parfois « TVAVPrestation » : pas de limite de mot.
  const tvaMontant = montantApres(texte, ["(?:montant\\s*)?t\\.?v\\.?a\\b", "t\\.?v\\.?a"]);
  const taux = texte.match(/t\.?v\.?a\.?\s*[:\-]?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i);
  let tauxTVA = taux ? Number(taux[1].replace(",", ".")) : undefined;
  if (tauxTVA === undefined && ht && ttc && ttc > ht) {
    // Taux déduit, arrondi aux taux tunisiens usuels.
    const brut = ((ttc - (timbre ?? 0)) / ht - 1) * 100;
    tauxTVA = [0, 7, 13, 19].reduce((a, b) => (Math.abs(b - brut) < Math.abs(a - brut) ? b : a), 19);
  }
  // HT absent mais TTC et TVA lus : HT = TTC − TVA − timbre (cas d'une
  // facture à plusieurs taux ou en partie exonérée).
  if (ht === undefined && ttc !== undefined && tvaMontant !== undefined) {
    // Timbre non lu : 1 DT, comme le formulaire le suppose par défaut.
    const h = Math.round((ttc - tvaMontant - (timbre ?? 1)) * 1000) / 1000;
    if (h > 0) ht = h;
  }
  return {
    fournisseur: fournisseurConnu(texte, connus) ?? lireFournisseur(texte),
    matriculeFiscal: lireMatricule(texte),
    reference: lireReference(texte),
    date: lireDate(texte),
    montantHT: ht,
    tva: tvaMontant,
    tauxTVA,
    timbreFiscal: timbre,
    totalTTC: ttc,
  };
}
