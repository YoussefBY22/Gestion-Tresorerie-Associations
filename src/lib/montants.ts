/**
 * Écriture des montants — une seule façon, partout.
 *
 * Avant ce fichier, chaque écran formatait à sa manière : `toLocaleString`
 * sans décimales ici, `toFixed(3)` avec un point là, un `formaterDT` local
 * dans une troisième page. Le même solde s'écrivait « 12450.5 DT » sur un
 * écran et « 12 450 DT » sur l'autre, et l'utilisateur se demandait lequel
 * était juste.
 *
 * Le dinar se compte en millimes : trois décimales, toujours, dans les
 * tableaux et les pièces. Les formats courts (« 12,4 k ») ne servent qu'aux
 * axes de graphiques, où la place manque et où l'ordre de grandeur suffit.
 */

const FORMAT_MONTANT = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

const FORMAT_ENTIER = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/**
 * Séparateur de milliers : l'espace insécable ordinaire (U+00A0), et non
 * l'espace fine (U+202F) qu'Intl produit pour le français.
 *
 * L'espace fine est la bonne typographie, mais dans un grand chiffre au
 * crénage serré elle disparaît presque : « 18 734 » se lisait « 18734 », sur
 * les cartes du tableau de bord comme sur celles de la caisse. L'espace
 * insécable reste visible à toute taille et ne coupe pas davantage le
 * nombre en fin de ligne.
 */
const groupes = (texte: string) => texte.replace(/\u202f/g, "\u00a0");
const MONTANT = { format: (n: number) => groupes(FORMAT_MONTANT.format(n)) };
const ENTIER = { format: (n: number) => groupes(FORMAT_ENTIER.format(n)) };

export function dt(montant: number): string {
  return `${MONTANT.format(montant)} DT`;
}

/**
 * Le nombre seul, trois décimales et séparateur de milliers, sans unité :
 * pour une colonne dont l'en-tête dit déjà « DT », ou un texte qui place
 * l'unité lui-même.
 */
export function nombreDT(montant: number): string {
  return MONTANT.format(montant);
}

/** Sans décimales, pour les chiffres clés où le millime ne dit rien. */
export function dtArrondi(montant: number): string {
  return `${ENTIER.format(Math.round(montant))} DT`;
}

/**
 * Sépare la partie entière des décimales, pour les afficher différemment :
 * le grand chiffre d'un tableau de bord se lit à l'entier, les millimes
 * restent visibles mais en retrait.
 */
export function partiesMontant(montant: number): { entier: string; decimales: string } {
  const texte = MONTANT.format(montant);
  const i = texte.lastIndexOf(",");
  if (i < 0) return { entier: texte, decimales: "" };
  return { entier: texte.slice(0, i), decimales: texte.slice(i) };
}

/** Écart signé : « +1 250,000 DT », « −300,000 DT ». Vrai signe moins. */
export function dtSigne(montant: number): string {
  if (montant === 0) return dt(0);
  const signe = montant > 0 ? "+" : "\u2212";
  return `${signe}${dt(Math.abs(montant))}`;
}

/** Pourcentage signé, une décimale : « +8,4 % ». */
export function pourcentSigne(valeur: number): string {
  const signe = valeur > 0 ? "+" : valeur < 0 ? "\u2212" : "";
  const texte = groupes(
    new Intl.NumberFormat("fr-FR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(Math.abs(valeur))
  );
  return `${signe}${texte}\u00a0%`;
}

/**
 * Format court pour les axes : « 850 », « 12,4 k », « 1,2 M ».
 * Jamais pour un montant qu'on lit comme une valeur comptable.
 */
export function court(montant: number): string {
  const abs = Math.abs(montant);
  const signe = montant < 0 ? "\u2212" : "";
  const un = (n: number) =>
    groupes(new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n));
  if (abs >= 1_000_000) return `${signe}${un(abs / 1_000_000)}\u00a0M`;
  if (abs >= 1_000) return `${signe}${un(abs / 1_000)}\u00a0k`;
  return `${signe}${ENTIER.format(abs)}`;
}
