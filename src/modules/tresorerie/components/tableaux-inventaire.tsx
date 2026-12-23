"use client";

import { Boxes, History } from "lucide-react";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { dt } from "@/lib/montants";

/**
 * Inventaire : la liste des biens et le journal des mouvements, sur le
 * tableau commun. Les valeurs (stock, amortissement, VNC) arrivent déjà
 * calculées du serveur : le stock se déduit des mouvements, il ne se saisit
 * jamais à la main.
 */

export type LigneBien = {
  id: string;
  reference: string;
  designation: string;
  categorie: string;
  categorieLibelle: string;
  etatLibelle: string;
  localisation: string;
  acquisition: string;
  acquisitionISO: string;
  stock: number;
  valeurUnitaire: number;
  duree: number | null;
  taux: number | null;
  amortiCumule: number;
  totalementAmorti: boolean;
  vnc: number;
};

export type LigneMouvement = {
  cle: string;
  date: string;
  dateISO: string;
  bien: string;
  designation: string;
  motif: string;
  motifLibelle: string;
  reference: string;
  quantite: number;
  beneficiaire: string;
};

const colonnesBiens: ColonneTable<LigneBien>[] = [
  {
    cle: "reference",
    libelle: "Référence",
    rendu: (b) => <span className="font-mono text-xs">{b.reference}</span>,
    valeurTri: (b) => b.reference,
    valeurCsv: (b) => b.reference,
    className: "w-32",
  },
  {
    cle: "designation",
    libelle: "Désignation",
    rendu: (b) => (
      <span
        className="block truncate font-medium"
        title={[b.designation, `acquis le ${b.acquisition}`, b.localisation, b.etatLibelle]
          .filter(Boolean)
          .join(" · ")}
      >
        {b.designation}
      </span>
    ),
    valeurTri: (b) => b.designation,
    valeurCsv: (b) => b.designation,
  },
  {
    cle: "categorie",
    libelle: "Catégorie",
    rendu: (b) => (
      <span className="block truncate text-xs text-muted-foreground">{b.categorieLibelle}</span>
    ),
    valeurTri: (b) => b.categorieLibelle,
    valeurCsv: (b) => b.categorieLibelle,
    className: "w-40",
  },
  {
    cle: "acquisition",
    libelle: "Acquis le",
    rendu: () => null,
    valeurCsv: (b) => b.acquisitionISO,
    exportSeulement: true,
  },
  {
    cle: "stock",
    libelle: "Stock",
    alignement: "droite",
    rendu: (b) => (
      <span className={`tabular-nums ${b.stock <= 0 ? "text-muted-foreground" : ""}`}>
        {b.stock}
      </span>
    ),
    valeurTri: (b) => b.stock,
    valeurCsv: (b) => b.stock,
    className: "w-20",
  },
  {
    cle: "valeur",
    libelle: "Valeur unit.",
    alignement: "droite",
    rendu: (b) => <span className="whitespace-nowrap tabular-nums">{dt(b.valeurUnitaire)}</span>,
    valeurTri: (b) => b.valeurUnitaire,
    valeurCsv: (b) => b.valeurUnitaire.toFixed(3),
    className: "w-36",
  },
  {
    cle: "amortissement",
    libelle: "Amortissement",
    rendu: (b) =>
      b.taux === null ? (
        <span className="text-xs text-muted-foreground">Non amortissable</span>
      ) : (
        <span
          className={`text-xs ${b.totalementAmorti ? "text-muted-foreground" : ""}`}
          title={`Cumulé : ${dt(b.amortiCumule)}${b.totalementAmorti ? " · totalement amorti" : ""}`}
        >
          {b.duree} an{(b.duree ?? 0) > 1 ? "s" : ""} · {String(b.taux).replace(".", ",")} %
        </span>
      ),
    valeurTri: (b) => b.taux ?? -1,
    valeurCsv: (b) => (b.taux === null ? "" : `${b.duree} ans · ${b.taux} %`),
    className: "w-32",
  },
  {
    cle: "vnc",
    libelle: "VNC",
    alignement: "droite",
    rendu: (b) => <span className="whitespace-nowrap font-medium tabular-nums">{dt(b.vnc)}</span>,
    valeurTri: (b) => b.vnc,
    valeurCsv: (b) => b.vnc.toFixed(3),
    className: "w-36",
  },
];

export function TableauBiens({
  biens,
  categories,
}: {
  biens: LigneBien[];
  categories: { valeur: string; libelle: string }[];
}) {
  return (
    <DataTable
      lignes={biens}
      cleLigne={(b) => b.id}
      colonnes={colonnesBiens}
      rechercheTexte={(b) => `${b.reference} ${b.designation} ${b.localisation}`}
      placeholderRecherche="Rechercher un bien, une référence"
      filtres={[
        {
          cle: "categorie",
          libelle: "Catégorie",
          options: categories,
          predicat: (b, v) => b.categorie === v,
        },
        {
          cle: "amortissement",
          libelle: "Amortissement",
          options: [
            { valeur: "en-cours", libelle: "En cours" },
            { valeur: "amorti", libelle: "Totalement amorti" },
            { valeur: "aucun", libelle: "Non amortissable" },
          ],
          predicat: (b, v) =>
            v === "aucun" ? b.taux === null : v === "amorti" ? b.totalementAmorti : b.taux !== null && !b.totalementAmorti,
        },
        {
          cle: "stock",
          libelle: "Stock",
          options: [{ valeur: "rupture", libelle: "En rupture" }],
          predicat: (b) => b.stock <= 0,
        },
      ]}
      triInitial={{ cle: "reference", sens: 1 }}
      exportCsv={{ nomFichier: "inventaire" }}
      icone={<Boxes size={28} />}
      titreVide="Inventaire vide"
      descriptionVide="Enregistrez le premier bien pour suivre sa valeur et ses sorties."
      resume={(filtrees) => (
        <span className="tabular-nums">VNC {dt(filtrees.reduce((s, b) => s + b.vnc, 0))}</span>
      )}
    />
  );
}

const colonnesMouvements: ColonneTable<LigneMouvement>[] = [
  {
    cle: "date",
    libelle: "Date",
    rendu: (m) => <span className="whitespace-nowrap text-[13px] tabular-nums">{m.date}</span>,
    valeurTri: (m) => m.dateISO,
    valeurCsv: (m) => m.dateISO,
    className: "w-32",
  },
  {
    cle: "bien",
    libelle: "Bien",
    rendu: (m) => (
      <span className="block truncate" title={m.designation}>
        <span className="font-mono text-xs">{m.bien}</span>{" "}
        <span className="text-muted-foreground">{m.designation}</span>
      </span>
    ),
    valeurTri: (m) => m.bien,
    valeurCsv: (m) => `${m.bien} ${m.designation}`,
  },
  {
    cle: "motif",
    libelle: "Motif",
    rendu: (m) => (
      <span className="block truncate text-xs" title={m.reference || undefined}>
        {m.motifLibelle}
      </span>
    ),
    valeurTri: (m) => m.motifLibelle,
    valeurCsv: (m) => m.motifLibelle,
    className: "w-44",
  },
  {
    cle: "quantite",
    libelle: "Qté",
    alignement: "droite",
    rendu: (m) => (
      <span className={`font-medium tabular-nums ${m.quantite < 0 ? "text-danger" : "text-success"}`}>
        {m.quantite > 0 ? "+" : m.quantite < 0 ? "\u2212" : ""}
        {Math.abs(m.quantite)}
      </span>
    ),
    valeurTri: (m) => m.quantite,
    valeurCsv: (m) => m.quantite,
    className: "w-20",
  },
  {
    cle: "beneficiaire",
    libelle: "Bénéficiaire",
    rendu: (m) => (
      <span className="block truncate text-muted-foreground">{m.beneficiaire || "—"}</span>
    ),
    valeurTri: (m) => m.beneficiaire,
    valeurCsv: (m) => m.beneficiaire,
  },
];

export function TableauMouvements({
  mouvements,
  motifs,
}: {
  mouvements: LigneMouvement[];
  motifs: { valeur: string; libelle: string }[];
}) {
  return (
    <DataTable
      lignes={mouvements}
      cleLigne={(m) => m.cle}
      colonnes={colonnesMouvements}
      rechercheTexte={(m) => `${m.bien} ${m.designation} ${m.beneficiaire} ${m.reference}`}
      placeholderRecherche="Rechercher un bien, un bénéficiaire"
      filtres={[
        { cle: "motif", libelle: "Motif", options: motifs, predicat: (m, v) => m.motif === v },
      ]}
      triInitial={{ cle: "date", sens: -1 }}
      parPage={10}
      exportCsv={{ nomFichier: "mouvements-inventaire" }}
      icone={<History size={28} />}
      titreVide="Aucun mouvement"
    />
  );
}
