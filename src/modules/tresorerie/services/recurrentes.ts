/**
 * Opérations récurrentes — logique pure, testée.
 *
 * Loyer, assurance, abonnement : la même opération revient chaque mois. Au
 * lieu de la ressaisir, l'application la propose : même tiers, même
 * catégorie, même sens et même montant (à 1 % près) les deux mois
 * précédents, et pas encore saisie ce mois-ci. Une confirmation remplace
 * une saisie.
 */

export type FluxRecurrent = {
  tiers: string;
  categorie: string;
  montant: number;
  type: string;
  /** AAAA-MM-JJ */
  date: string;
  compte?: string;
  modePaiement?: string;
};

export type Proposition = {
  cle: string;
  tiers: string;
  categorie: string;
  montant: number;
  type: string;
  compte?: string;
  modePaiement?: string;
  /** Date proposée ce mois-ci (même jour que d'habitude). */
  date: string;
};

const mois = (iso: string) => iso.slice(0, 7);
const cleDe = (f: FluxRecurrent) => `${f.type}|${f.tiers.trim().toLowerCase()}|${f.categorie}`;

function moisPrecedent(m: string, decalage: number): string {
  const [a, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(a, mo - 1 - decalage, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function propositionsRecurrentes(flux: FluxRecurrent[], aujourdhui: string): Proposition[] {
  const courant = mois(aujourdhui);
  const m1 = moisPrecedent(courant, 1);
  const m2 = moisPrecedent(courant, 2);
  const parCle = new Map<string, FluxRecurrent[]>();
  for (const f of flux) parCle.set(cleDe(f), [...(parCle.get(cleDe(f)) ?? []), f]);

  const propositions: Proposition[] = [];
  for (const [cle, liste] of parCle) {
    if (liste.some((f) => mois(f.date) === courant)) continue; // déjà saisie
    const dernier = liste.filter((f) => mois(f.date) === m1).at(-1);
    const avant = liste.filter((f) => mois(f.date) === m2).at(-1);
    if (!dernier || !avant) continue;
    if (Math.abs(dernier.montant - avant.montant) > Math.max(0.01, dernier.montant * 0.01)) continue;
    const jour = Math.min(Number(dernier.date.slice(8, 10)), 28);
    propositions.push({
      cle,
      tiers: dernier.tiers,
      categorie: dernier.categorie,
      montant: dernier.montant,
      type: dernier.type,
      compte: dernier.compte,
      modePaiement: dernier.modePaiement,
      date: `${courant}-${String(jour).padStart(2, "0")}`,
    });
  }
  return propositions.sort((a, b) => a.date.localeCompare(b.date));
}
