"use client";

import { FileCheck2 } from "lucide-react";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { dt } from "@/lib/montants";

/** Déclarations fiscales déposées sur l'exercice, avec leur preuve de dépôt. */

export type LigneDeclarationDeposee = {
  id: string;
  obligation: string;
  periode: string;
  montant: number | null;
  depot: string;
  depotISO: string;
  preuve: string;
};

const colonnes: ColonneTable<LigneDeclarationDeposee>[] = [
  {
    cle: "obligation",
    libelle: "Obligation",
    rendu: (d) => <span className="block truncate font-medium">{d.obligation}</span>,
    valeurTri: (d) => d.obligation,
    valeurCsv: (d) => d.obligation,
  },
  {
    cle: "periode",
    libelle: "Période",
    rendu: (d) => <span className="font-mono text-xs">{d.periode}</span>,
    valeurTri: (d) => d.periode,
    valeurCsv: (d) => d.periode,
    className: "w-28",
  },
  {
    cle: "montant",
    libelle: "Montant",
    alignement: "droite",
    rendu: (d) => (
      <span className="whitespace-nowrap tabular-nums">{d.montant ? dt(d.montant) : "—"}</span>
    ),
    valeurTri: (d) => d.montant ?? 0,
    valeurCsv: (d) => (d.montant ?? 0).toFixed(3),
    className: "w-36",
  },
  {
    cle: "depot",
    libelle: "Déposée le",
    rendu: (d) => <span className="whitespace-nowrap text-[13px] tabular-nums">{d.depot}</span>,
    valeurTri: (d) => d.depotISO,
    valeurCsv: (d) => d.depotISO,
    className: "w-32",
  },
  {
    cle: "preuve",
    libelle: "Preuve",
    rendu: (d) =>
      d.preuve ? (
        <span className="block truncate text-xs text-success" title={d.preuve}>
          {d.preuve}
        </span>
      ) : (
        <span className="text-xs text-warning">Manquante</span>
      ),
    valeurCsv: (d) => d.preuve,
    className: "w-48",
  },
];

export function TableauDeclarationsDeposees({ lignes }: { lignes: LigneDeclarationDeposee[] }) {
  return (
    <DataTable
      lignes={lignes}
      cleLigne={(d) => d.id}
      colonnes={colonnes}
      rechercheTexte={(d) => `${d.obligation} ${d.periode} ${d.preuve}`}
      placeholderRecherche="Rechercher une obligation, une période"
      triInitial={{ cle: "depot", sens: -1 }}
      exportCsv={{ nomFichier: "declarations-deposees" }}
      icone={<FileCheck2 size={28} />}
      titreVide="Aucune déclaration déposée"
      descriptionVide="Les dépôts enregistrés depuis l'échéancier apparaissent ici."
      parPage={10}
    />
  );
}
