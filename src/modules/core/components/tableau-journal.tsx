"use client";

import { ScrollText } from "lucide-react";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";

/** Journal d'activité : libellés lisibles, code technique au survol. */

export type LigneJournal = {
  id: string;
  horodatage: string;
  horodatageISO: string;
  qui: string;
  action: string;
  actionCode: string;
  objet: string;
  details: string;
};

const colonnes: ColonneTable<LigneJournal>[] = [
  {
    cle: "date",
    libelle: "Date",
    rendu: (l) => <span className="whitespace-nowrap text-[13px] tabular-nums">{l.horodatage}</span>,
    valeurTri: (l) => l.horodatageISO,
    valeurCsv: (l) => l.horodatageISO,
    className: "w-40",
  },
  {
    cle: "qui",
    libelle: "Qui",
    rendu: (l) => (
      <span className="block truncate text-muted-foreground" title={l.qui}>
        {l.qui}
      </span>
    ),
    valeurTri: (l) => l.qui,
    valeurCsv: (l) => l.qui,
    className: "w-48",
  },
  {
    cle: "action",
    libelle: "Action",
    rendu: (l) => (
      <span className="block truncate" title={l.actionCode}>
        <span className="font-medium">{l.action}</span>
        <span className="text-muted-foreground"> · {l.objet}</span>
      </span>
    ),
    valeurTri: (l) => `${l.objet} ${l.action}`,
    valeurCsv: (l) => `${l.action} · ${l.objet}`,
    className: "w-72",
  },
  {
    cle: "code",
    libelle: "Code",
    rendu: () => null,
    valeurCsv: (l) => l.actionCode,
    exportSeulement: true,
  },
  {
    cle: "details",
    libelle: "Détails",
    rendu: (l) => (
      <span className="block truncate text-muted-foreground" title={l.details}>
        {l.details || "—"}
      </span>
    ),
    valeurCsv: (l) => l.details,
  },
];

export function TableauJournal({ lignes }: { lignes: LigneJournal[] }) {
  const objets = [...new Set(lignes.map((l) => l.objet))].sort();
  const personnes = [...new Set(lignes.map((l) => l.qui))].sort();
  return (
    <DataTable
      lignes={lignes}
      cleLigne={(l) => l.id}
      colonnes={colonnes}
      rechercheTexte={(l) => `${l.action} ${l.objet} ${l.details} ${l.qui} ${l.actionCode}`}
      placeholderRecherche="Rechercher une action, un détail"
      filtres={[
        {
          cle: "objet",
          libelle: "Objet",
          options: objets.map((o) => ({ valeur: o, libelle: o })),
          predicat: (l, v) => l.objet === v,
        },
        ...(personnes.length > 1
          ? [
              {
                cle: "qui",
                libelle: "Qui",
                options: personnes.map((p) => ({ valeur: p, libelle: p })),
                predicat: (l: LigneJournal, v: string) => l.qui === v,
              },
            ]
          : []),
      ]}
      triInitial={{ cle: "date", sens: -1 }}
      exportCsv={{ nomFichier: "journal-activite" }}
      icone={<ScrollText size={28} />}
      titreVide="Journal vide"
      descriptionVide="Les actions apparaissent ici dès la première modification."
    />
  );
}
