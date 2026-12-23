import {
  formaterDate,
  formaterMontantDT,
  type StructureDocument,
} from "../structure";

/**
 * Rapport financier mensuel — le classeur `S2-RAPM-xx` du drive (transactions,
 * suivi budgétaire, récapitulatif), rendu imprimable et archivable.
 *
 * Il répond à trois questions dans cet ordre : où en est la trésorerie, d'où
 * vient et où va l'argent du mois, et tient-on le budget.
 */

export type LigneCategorie = {
  categorie: string;
  prevu: number;
  realise: number;
  ecart: number;
  depassement: boolean;
};

export type DonneesRapportMensuel = {
  reference: string;
  /** Mois, ou période (« octobre – décembre 2026 ») d'un rapport groupé. */
  libelleMois: string;
  /** Titre choisi par la personne (« Rapport du 1er trimestre »…). */
  titreDocument?: string;
  /** Rapport sur plusieurs mois : libellés « de la période ». */
  plusieursMois?: boolean;
  mandat: string;
  arreteLe: Date;
  soldes: {
    caisseDebut: number;
    banqueDebut: number;
    caisseFin: number;
    banqueFin: number;
  };
  entrees: number;
  sorties: number;
  /** Opérations dont la pièce justificative manque encore. */
  sansJustificatif: number;
  produits: LigneCategorie[];
  charges: LigneCategorie[];
  /** Rapport sur plusieurs mois : encaissements et décaissements de chaque mois. */
  parMois?: { libelle: string; entrees: number; sorties: number }[];
  emetteur?: string;
  filigrane?: string;
};

/** Graphiques du rapport : charges réalisé/prévu, et mois par mois si groupé. */
function graphiques(d: DonneesRapportMensuel) {
  const blocs: (
    | { type: "section"; titre: string }
    | { type: "barres"; titre?: string; legende?: string; items: { libelle: string; valeur: number; reference?: number; texte: string; alerte?: boolean }[] }
  )[] = [];
  const charges = d.charges
    .filter((l) => l.prevu > 0 || l.realise > 0)
    .sort((a, b) => Math.max(b.prevu, b.realise) - Math.max(a.prevu, a.realise))
    .slice(0, 10);
  if (charges.length) {
    blocs.push({ type: "section", titre: "En un coup d'œil" });
    blocs.push({
      type: "barres",
      titre: "Charges : réalisé et prévu",
      legende: "Barre : réalisé · trait : prévu · en rouge : dépassement",
      items: charges.map((l) => ({
        libelle: l.categorie,
        valeur: l.realise,
        reference: l.prevu,
        texte: `${formaterMontantDT(l.realise)} / ${formaterMontantDT(l.prevu)}`,
        alerte: l.prevu > 0 && l.realise > l.prevu,
      })),
    });
  }
  if (d.parMois && d.parMois.length > 1) {
    blocs.push({
      type: "barres",
      titre: "Encaissements par mois",
      items: d.parMois.map((m) => ({ libelle: m.libelle, valeur: m.entrees, texte: formaterMontantDT(m.entrees) })),
    });
    blocs.push({
      type: "barres",
      titre: "Décaissements par mois",
      items: d.parMois.map((m) => ({ libelle: m.libelle, valeur: m.sorties, texte: formaterMontantDT(m.sorties) })),
    });
  }
  return blocs;
}

function totalRealise(lignes: LigneCategorie[]): number {
  return lignes.reduce((s, l) => s + l.realise, 0);
}

export function construireRapportFinancierMensuel(
  d: DonneesRapportMensuel
): StructureDocument {
  const debut = d.soldes.caisseDebut + d.soldes.banqueDebut;
  const fin = d.soldes.caisseFin + d.soldes.banqueFin;

  const tableauCategories = (titre: string, lignes: LigneCategorie[]) =>
    lignes.length === 0
      ? []
      : ([
          { type: "section" as const, titre },
          {
            type: "tableau" as const,
            colonnes: [
              { libelle: "Catégorie", largeur: 4 },
              { libelle: "Prévu", largeur: 2, alignement: "droite" as const },
              { libelle: "Réalisé", largeur: 2, alignement: "droite" as const },
              { libelle: "Écart", largeur: 2, alignement: "droite" as const },
            ],
            lignes: lignes.map((l) => [
              // Le dépassement est signalé dans la ligne : un tableau imprimé
              // n'a pas de couleur pour le dire.
              l.depassement ? `${l.categorie}  (dépassement)` : l.categorie,
              formaterMontantDT(l.prevu),
              formaterMontantDT(l.realise),
              formaterMontantDT(l.ecart),
            ]),
          },
        ]);

  return {
    titre: d.titreDocument?.trim() || (d.plusieursMois ? "Rapport financier" : "Rapport financier mensuel"),
    sousTitre: `${d.libelleMois} — mandat ${d.mandat}`,
    reference: d.reference,
    date: formaterDate(d.arreteLe),
    filigrane: d.filigrane,
    mentionPied: "Établi à partir du journal des opérations",
    blocs: [
      { type: "section", titre: "Trésorerie" },
      {
        type: "tableau",
        colonnes: [
          { libelle: "Avoir", largeur: 3 },
          { libelle: d.plusieursMois ? "Début de période" : "Début de mois", largeur: 2, alignement: "droite" },
          { libelle: d.plusieursMois ? "Fin de période" : "Fin de mois", largeur: 2, alignement: "droite" },
        ],
        lignes: [
          [
            "Caisse",
            formaterMontantDT(d.soldes.caisseDebut),
            formaterMontantDT(d.soldes.caisseFin),
          ],
          [
            "Compte bancaire",
            formaterMontantDT(d.soldes.banqueDebut),
            formaterMontantDT(d.soldes.banqueFin),
          ],
          ["Total", formaterMontantDT(debut), formaterMontantDT(fin)],
        ],
      },
      {
        type: "total",
        items: [
          { label: d.plusieursMois ? "Encaissements de la période" : "Encaissements du mois", valeur: formaterMontantDT(d.entrees) },
          { label: d.plusieursMois ? "Décaissements de la période" : "Décaissements du mois", valeur: formaterMontantDT(d.sorties) },
          {
            label: "Variation de trésorerie",
            valeur: formaterMontantDT(fin - debut),
            fort: true,
          },
        ],
      },

      ...graphiques(d),

      ...tableauCategories("Produits", d.produits),
      ...tableauCategories("Charges", d.charges),

      ...(d.sansJustificatif > 0
        ? ([
            {
              type: "encadre" as const,
              titre: "Pièces manquantes",
              texte: `${d.sansJustificatif} opération(s) du mandat n'ont pas encore de justificatif rattaché. La clôture ne peut être considérée comme définitive tant qu'elles ne sont pas régularisées.`,
            },
          ])
        : []),

      {
        type: "signatures",
        cases: [
          { role: "Le Trésorier", nom: d.emetteur },
          { role: "Le Président" },
        ],
      },
    ],
  };
}

/** Totaux exposés pour l'écran, afin de ne pas les recalculer différemment. */
export function totauxRapport(d: {
  produits: LigneCategorie[];
  charges: LigneCategorie[];
}) {
  return {
    produits: totalRealise(d.produits),
    charges: totalRealise(d.charges),
  };
}
