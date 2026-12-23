"use client";

import { Landmark } from "lucide-react";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { dt } from "@/lib/montants";

/**
 * Registre des créances : une ligne par facture émise non encaissée.
 * Rien ne s'y saisit ; un clic sur une ligne ouvre les factures, où elle se
 * corrige ou s'encaisse.
 */

export type LigneCreance = {
  id: string;
  client: string;
  projet: string;
  numero: string;
  montantTTC: number;
  /** AAAA-MM-JJ */
  echeance: string;
  enRetard: boolean;
};

const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const colonnes: ColonneTable<LigneCreance>[] = [
  {
    cle: "client",
    libelle: "Client",
    rendu: (l) => (
      <span className="block truncate font-medium" title={l.client}>
        {l.client}
      </span>
    ),
    valeurTri: (l) => l.client,
    valeurCsv: (l) => l.client,
  },
  {
    cle: "projet",
    libelle: "Projet",
    rendu: (l) => (
      <span className="block truncate text-muted-foreground" title={l.projet}>
        {l.projet}
      </span>
    ),
    valeurTri: (l) => l.projet,
    valeurCsv: (l) => l.projet,
  },
  {
    cle: "numero",
    libelle: "Facture",
    rendu: (l) => <span className="font-mono text-xs">{l.numero}</span>,
    valeurTri: (l) => l.numero,
    valeurCsv: (l) => l.numero,
    className: "w-32",
  },
  {
    cle: "montant",
    libelle: "Montant TTC",
    alignement: "droite",
    rendu: (l) => (
      <span className="whitespace-nowrap tabular-nums">{dt(l.montantTTC)}</span>
    ),
    valeurTri: (l) => l.montantTTC,
    valeurCsv: (l) => l.montantTTC.toFixed(3),
    className: "w-40",
  },
  {
    cle: "echeance",
    libelle: "Échéance",
    rendu: (l) => (
      <span
        className={`whitespace-nowrap tabular-nums ${l.enRetard ? "text-danger" : ""}`}
      >
        {DATE_COURTE.format(new Date(l.echeance))}
      </span>
    ),
    valeurTri: (l) => l.echeance,
    valeurCsv: (l) => l.echeance,
    className: "w-32",
  },
  {
    cle: "etat",
    libelle: "État",
    rendu: (l) =>
      l.enRetard ? (
        <Badge variant="danger">En retard</Badge>
      ) : (
        <span className="text-xs text-muted-foreground">Dans les délais</span>
      ),
    valeurTri: (l) => (l.enRetard ? 0 : 1),
    valeurCsv: (l) => (l.enRetard ? "En retard" : "Dans les délais"),
    className: "w-32",
  },
];

export function TableauCreances({ lignes }: { lignes: LigneCreance[] }) {
  return (
    <DataTable
      lignes={lignes}
      cleLigne={(l) => l.id}
      colonnes={colonnes}
      rechercheTexte={(l) => `${l.client} ${l.projet} ${l.numero}`}
      placeholderRecherche="Rechercher un client, une facture"
      filtres={[
        {
          cle: "etat",
          libelle: "État",
          options: [
            { valeur: "retard", libelle: "En retard" },
            { valeur: "delais", libelle: "Dans les délais" },
          ],
          predicat: (l, v) => (v === "retard" ? l.enRetard : !l.enRetard),
        },
      ]}
      lienLigne={() => "/tresorerie/factures"}
      triInitial={{ cle: "echeance", sens: 1 }}
      exportCsv={{ nomFichier: "creances" }}
      icone={<Landmark size={28} />}
      titreVide="Aucune créance"
      descriptionVide="Toutes les factures émises sont encaissées."
      resume={(filtrees) => (
        <span className="tabular-nums">
          Total {dt(filtrees.reduce((s, l) => s + l.montantTTC, 0))}
        </span>
      )}
    />
  );
}
