/**
 * Donateur personne physique ou personne morale.
 *
 * Le décret-loi 2011-88 demande l'identité du donateur : la CIN pour une
 * personne physique. Une fondation, une mairie ou une entreprise n'en a pas —
 * l'alerte « sans CIN » les signalait à tort. Faute d'un champ dédié, la
 * forme se lit dans le nom (fondation, association, société, SARL…).
 */
const MOTS_ORGANISATION =
  /(?<![\p{L}\d])(fondation|association|amicale|club|f[ée]d[ée]ration|union|ligue|conf[ée]d[ée]ration|ong|mairie|municipalit[ée]|commune|gouvernorat|minist[èe]re|office|agence|ambassade|consulat|programme|institut|universit[ée]|[ée]cole|facult[ée]|lyc[ée]e|centre|soci[ée]t[ée]|entreprise|groupe|banque|assurances?|compagnie|holding|cabinet|laboratoire|clinique|h[ôo]tel|sarl|suarl|s\.?a\.?|sas|sa|gie|ets|[ée]tablissements?)(?![\p{L}\d])/iu;

export function estOrganisation(nom: string | null | undefined): boolean {
  return MOTS_ORGANISATION.test((nom ?? "").trim());
}

/** Don en numéraire d'une personne physique, sans CIN : à compléter. */
export function cinManquante(d: { nature: string; cin?: string | null; donateur: string }): boolean {
  return d.nature === "NUMERAIRE" && !d.cin && !estOrganisation(d.donateur);
}
