/**
 * Rapprochement bancaire par import du relevé (CSV) — logique pure, testée.
 *
 * Les banques tunisiennes exportent le relevé en CSV (séparateur « ; » le
 * plus souvent, montants à la virgule, débit et crédit en deux colonnes ou
 * un seul montant signé). Pas de connexion bancaire : le fichier est lu dans
 * le navigateur, puis chaque ligne est rapprochée d'une opération du compte
 * banque — même montant, même sens, date à quelques jours près.
 */

export type LigneReleve = {
  date: string;
  libelle: string;
  montant: number;
  /** Montant lu sur une photo avec un chiffre douteux : à vérifier. */
  incertain?: boolean;
};
export type OperationBanque = { id: string; date: string; montant: number; entree: boolean; tiers: string };

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function lireNombre(brut: string): number | null {
  const t = brut.replace(/\s|\u00a0/g, "").replace(/[A-Za-z]/g, "");
  if (!t) return null;
  const virgule = t.lastIndexOf(",");
  const point = t.lastIndexOf(".");
  const normal = virgule > point ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

function lireDateReleve(brut: string): string | null {
  const t = brut.trim();
  let m = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) {
    const a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Découpe une ligne CSV (guillemets gérés). */
function cellules(ligne: string, sep: string): string[] {
  const res: string[] = [];
  let cour = "";
  let guillemets = false;
  for (const c of ligne) {
    if (c === '"') guillemets = !guillemets;
    else if (c === sep && !guillemets) {
      res.push(cour);
      cour = "";
    } else cour += c;
  }
  res.push(cour);
  return res.map((x) => x.trim());
}

/** Lit un relevé CSV ; les lignes illisibles (en-têtes, soldes) sont ignorées. */
export function lireReleveCsv(texte: string): LigneReleve[] {
  const lignes = texte.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lignes.length === 0) return [];
  const sep = [";", "\t", ","].sort((a, b) => lignes[0].split(b).length - lignes[0].split(a).length)[0];

  // Repère les colonnes par l'en-tête, sinon par position (date, libellé, débit, crédit).
  let iDate = 0, iLib = 1, iDebit = 2, iCredit = 3, iMontant = -1, debut = 0;
  for (let k = 0; k < Math.min(5, lignes.length); k++) {
    const t = cellules(lignes[k], sep).map(sansAccent);
    if (t.some((x) => x.includes("date")) && t.some((x) => /libelle|designation|operation|description/.test(x))) {
      iDate = t.findIndex((x) => x.includes("date"));
      // « Date opération » contient « opération » : le libellé se cherche
      // d'abord par son nom propre, et jamais dans la colonne de la date.
      iLib = t.findIndex((x, i) => i !== iDate && /libelle|designation|description/.test(x));
      if (iLib < 0) iLib = t.findIndex((x, i) => i !== iDate && /operation/.test(x));
      iDebit = t.findIndex((x) => /debit/.test(x));
      iCredit = t.findIndex((x) => /credit/.test(x));
      iMontant = t.findIndex((x) => /^montant/.test(x));
      debut = k + 1;
      break;
    }
  }

  const releve: LigneReleve[] = [];
  for (const l of lignes.slice(debut)) {
    const c = cellules(l, sep);
    const date = lireDateReleve(c[iDate] ?? "");
    if (!date) continue;
    let montant: number | null = null;
    if (iMontant >= 0) montant = lireNombre(c[iMontant] ?? "");
    else {
      const debit = iDebit >= 0 ? lireNombre(c[iDebit] ?? "") : null;
      const credit = iCredit >= 0 ? lireNombre(c[iCredit] ?? "") : null;
      if (credit) montant = Math.abs(credit);
      else if (debit) montant = -Math.abs(debit);
    }
    if (!montant) continue;
    releve.push({ date, libelle: (c[iLib] ?? "").replace(/\s{2,}/g, " "), montant: Math.round(montant * 1000) / 1000 });
  }
  return releve;
}

const JOUR = 86_400_000;

/**
 * Rapproche relevé et opérations : même sens, même montant (au millime),
 * date à `toleranceJours` près, chaque opération au plus une fois.
 */
export function rapprocher(releve: LigneReleve[], operations: OperationBanque[], toleranceJours = 5) {
  const libres = new Set(operations.map((o) => o.id));
  const rapproches: { ligne: LigneReleve; operation: OperationBanque }[] = [];
  const aSaisir: LigneReleve[] = [];
  for (const ligne of releve) {
    const entree = ligne.montant > 0;
    const t = new Date(ligne.date).getTime();
    const candidates = operations
      .filter(
        (o) =>
          libres.has(o.id) &&
          o.entree === entree &&
          // Au millime ; un montant lu « à vérifier » (photo) admet 1 centime.
          Math.abs(o.montant - Math.abs(ligne.montant)) < (ligne.incertain ? 0.0105 : 0.0005) &&
          Math.abs(new Date(o.date).getTime() - t) <= toleranceJours * JOUR
      )
      .sort((a, b) => Math.abs(new Date(a.date).getTime() - t) - Math.abs(new Date(b.date).getTime() - t));
    if (candidates[0]) {
      libres.delete(candidates[0].id);
      rapproches.push({ ligne, operation: candidates[0] });
    } else aSaisir.push(ligne);
  }
  const debutReleve = releve.length ? Math.min(...releve.map((l) => new Date(l.date).getTime())) : 0;
  const finReleve = releve.length ? Math.max(...releve.map((l) => new Date(l.date).getTime())) : 0;
  // Opérations de la période du relevé que la banque ne montre pas.
  const absentesDuReleve = operations.filter((o) => {
    const t = new Date(o.date).getTime();
    return libres.has(o.id) && t >= debutReleve - JOUR && t <= finReleve + JOUR;
  });
  return { rapproches, aSaisir, absentesDuReleve };
}
