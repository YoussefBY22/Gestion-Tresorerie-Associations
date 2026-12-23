/**
 * Lecture d'une facture fournisseur à partir de son texte (OCR) — logique
 * pure, testée.
 *
 * Le texte vient de la reconnaissance optique faite dans le navigateur : il
 * est imparfait (espaces en trop, « O » pour « 0 », virgules ou points). On
 * n'en tire que ce qui se reconnaît sûrement, et la personne vérifie avant
 * d'enregistrer : un champ laissé vide vaut mieux qu'un montant inventé.
 */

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
    const apres = ligne.slice(ligne.search(re));
    const nombres = apres.match(/\d[\d\s.,oO]*\d|\d/g)?.filter((n) => !/^\d{1,2}$/.test(n.trim()) || apres.trim().endsWith(n));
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

export function lireDate(texte: string): string | undefined {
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
  return m ? m[1].replace(/[.]$/, "") : undefined;
}

/** Le nom du fournisseur : la première ligne parlante de l'en-tête. */
export function lireFournisseur(texte: string): string | undefined {
  const lignes = texte
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);
  const ignorer = /facture|devis|date|client|tél|tel\.|fax|adresse|matricule|code|page|^\d|www\.|@/i;
  const ligne = lignes.slice(0, 6).find((l) => !ignorer.test(l) && /[A-Za-zÀ-ÿ]{3}/.test(l));
  // Le bord du papier ou une ombre se lisent souvent « | », « _ » ou « — ».
  return ligne
    ?.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9.)]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, 120);
}

export function analyserFacture(texte: string): FactureLue {
  const ht = montantApres(texte, ["total\\s*h\\.?\\s*t\\.?", "montant\\s*h\\.?\\s*t\\.?", "\\bh\\.?t\\.?\\b"]);
  const ttc = montantApres(texte, ["total\\s*t\\.?t\\.?c\\.?", "net\\s*[àa]\\s*payer", "montant\\s*t\\.?t\\.?c\\.?"]);
  const timbre = montantApres(texte, ["timbre(?:\\s*fiscal)?"]);
  const tvaMontant = montantApres(texte, ["(?:montant\\s*)?t\\.?v\\.?a\\b"]);
  const taux = texte.match(/t\.?v\.?a\.?\s*[:\-]?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i);
  let tauxTVA = taux ? Number(taux[1].replace(",", ".")) : undefined;
  if (tauxTVA === undefined && ht && ttc && ttc > ht) {
    // Taux déduit, arrondi aux taux tunisiens usuels.
    const brut = ((ttc - (timbre ?? 0)) / ht - 1) * 100;
    tauxTVA = [0, 7, 13, 19].reduce((a, b) => (Math.abs(b - brut) < Math.abs(a - brut) ? b : a), 19);
  }
  return {
    fournisseur: lireFournisseur(texte),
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
