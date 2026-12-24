"use client";

import { useState } from "react";
import { cinManquante } from "@/modules/tresorerie/services/donateurs";
import { Gift, Paperclip, Pencil, TriangleAlert } from "lucide-react";
import {
  modifierDon,
  supprimerDon,
} from "@/modules/tresorerie/actions/registres";
import {
  PiecesRegistre,
  type PieceVue,
} from "@/modules/tresorerie/components/pieces-registre";
import {
  BoutonsCorrection,
  PanneauPieces,
} from "@/modules/tresorerie/components/ligne-registre";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Input } from "@/components/ui/input";
import { dt } from "@/lib/montants";

/**
 * Registre des dons — une ligne par don, corrigeable sur place.
 *
 * Un don s'enregistre au moment où il arrive, souvent vite et de mémoire :
 * la CIN du donateur manque, l'origine est mal cochée. Le registre étant ce
 * qu'on présente en cas de contrôle (décret-loi n° 2011-88), il doit pouvoir
 * se corriger sans passer par une ressaisie complète.
 */

export type LigneDon = {
  id: string;
  donateur: string;
  cin: string;
  nature: string;
  montant: number | null;
  descriptionNature: string;
  origine: string;
  provenance: string;
  date: string;
  dateISO: string;
  objet: string;
  pieces: PieceVue[];
};

type Options = {
  natures: readonly string[];
  libellesNature: Record<string, string>;
  origines: readonly string[];
  libellesOrigine: Record<string, string>;
  provenances: readonly string[];
  libellesProvenance: Record<string, string>;
};

type Ouverture = { id: string; mode: "corriger" | "pieces" } | null;

const CHAMP =
  "h-8 rounded-md border border-border bg-card px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

// La CIN ne se demande qu'à une personne physique (pas à une fondation, une mairie…).
const sansCin = (d: LigneDon) => cinManquante(d);

/** « Origine privée » → « Privée » : la colonne dit déjà qu'il s'agit de l'origine. */
const court = (libelle = "") => {
  const s = libelle.replace(/^Origine\s+/i, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function ListeDons({
  lignes,
  options,
  peutEcrire,
  filtresInitiaux,
}: {
  lignes: LigneDon[];
  options: Options;
  peutEcrire: boolean;
  filtresInitiaux?: Record<string, string>;
}) {
  const [ouvert, setOuvert] = useState<Ouverture>(null);

  const colonnes: ColonneTable<LigneDon>[] = [
    {
      cle: "date",
      libelle: "Date",
      rendu: (d) => <span className="whitespace-nowrap text-[13px] tabular-nums">{d.date}</span>,
      valeurTri: (d) => d.dateISO,
      valeurCsv: (d) => d.dateISO,
      className: "w-28",
    },
    {
      cle: "donateur",
      libelle: "Donateur",
      rendu: (d) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium" title={d.cin ? `${d.donateur} · CIN ${d.cin}` : d.donateur}>
            {d.donateur}
          </span>
          {/* Un pictogramme plutôt qu'une pastille : la pastille mangeait le
              nom du donateur, qui est ce qu'on cherche dans la colonne. */}
          {sansCin(d) ? (
            <TriangleAlert
              size={13}
              className="shrink-0 text-warning"
              aria-label="CIN manquante"
            >
              <title>CIN manquante : obligatoire pour une personne physique</title>
            </TriangleAlert>
          ) : null}
        </span>
      ),
      valeurTri: (d) => d.donateur,
      valeurCsv: (d) => d.donateur,
    },
    {
      cle: "objet",
      libelle: "Objet",
      rendu: (d) => (
        <span
          className="block truncate text-muted-foreground"
          title={[d.descriptionNature, d.objet].filter(Boolean).join(" — ")}
        >
          {d.objet || d.descriptionNature || "—"}
        </span>
      ),
      valeurCsv: (d) => d.objet,
    },
    {
      cle: "origine",
      libelle: "Origine",
      rendu: (d) => (
        <span className="block truncate text-xs text-muted-foreground">
          {court(options.libellesOrigine[d.origine])} · {options.libellesProvenance[d.provenance]}
        </span>
      ),
      valeurTri: (d) => d.origine,
      valeurCsv: (d) =>
        `${options.libellesOrigine[d.origine]} · ${options.libellesProvenance[d.provenance]}`,
      className: "w-36",
    },
    {
      cle: "montant",
      libelle: "Montant",
      alignement: "droite",
      rendu: (d) =>
        d.nature === "NUMERAIRE" ? (
          <span className="whitespace-nowrap tabular-nums">{dt(d.montant ?? 0)}</span>
        ) : (
          <span className="text-xs text-muted-foreground">
            {options.libellesNature[d.nature]}
          </span>
        ),
      valeurTri: (d) => d.montant ?? 0,
      valeurCsv: (d) => (d.montant ?? 0).toFixed(3),
      className: "w-32",
    },
    {
      cle: "pieces",
      libelle: "Pièces",
      rendu: (d) => (
        <button
          type="button"
          onClick={() => setOuvert({ id: d.id, mode: "pieces" })}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Paperclip size={13} aria-hidden />
          {d.pieces.length || "Ajouter"}
        </button>
      ),
      valeurTri: (d) => d.pieces.length,
      valeurCsv: (d) => d.pieces.length,
      className: "w-28",
    },
  ];

  return (
    <DataTable
      lignes={lignes}
      filtresInitiaux={filtresInitiaux}
      surClicLigne={peutEcrire ? (d) => setOuvert({ id: d.id, mode: "corriger" }) : undefined}
      cleLigne={(d) => d.id}
      colonnes={colonnes}
      rechercheTexte={(d) => `${d.donateur} ${d.cin} ${d.objet} ${d.descriptionNature}`}
      placeholderRecherche="Rechercher un donateur, un objet"
      filtres={[
        {
          cle: "nature",
          libelle: "Nature",
          options: options.natures.map((n) => ({ valeur: n, libelle: options.libellesNature[n] })),
          predicat: (d, v) => d.nature === v,
        },
        {
          cle: "origine",
          libelle: "Origine",
          options: options.origines.map((o) => ({ valeur: o, libelle: options.libellesOrigine[o] })),
          predicat: (d, v) => d.origine === v,
        },
        {
          cle: "cin",
          libelle: "CIN",
          options: [{ valeur: "manquante", libelle: "CIN manquante" }],
          predicat: (d) => sansCin(d),
        },
      ]}
      triInitial={{ cle: "date", sens: -1 }}
      exportCsv={{ nomFichier: "dons" }}
      icone={<Gift size={28} />}
      titreVide="Aucun don"
      resume={(filtrees) => (
        <span className="tabular-nums">
          Numéraire{" "}
          {dt(
            filtrees.reduce(
              (s, d) => s + (d.nature === "NUMERAIRE" ? (d.montant ?? 0) : 0),
              0
            )
          )}
        </span>
      )}
      edition={{
        cle: ouvert?.id ?? null,
        rendu: (d) =>
          ouvert?.mode === "corriger" ? (
            <FormulaireCorrection d={d} options={options} fermer={() => setOuvert(null)} />
          ) : (
            <PanneauPieces titre={d.donateur} fermer={() => setOuvert(null)}>
              <PiecesRegistre
                registre="dons"
                ligneId={d.id}
                pieces={d.pieces}
                peutEcrire={peutEcrire}
              />
            </PanneauPieces>
          ),
      }}
      actionsEnColonne
      actionsLigne={
        peutEcrire
          ? (d) => (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger le don de ${d.donateur}`}
                  onClick={() => setOuvert({ id: d.id, mode: "corriger" })}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                <BoutonSupprimer
                  action={supprimerDon}
                  champs={{ donId: d.id }}
                  objet={`le don de ${d.donateur}`}
                />
              </>
            )
          : undefined
      }
    />
  );
}

function FormulaireCorrection({
  d,
  options,
  fermer,
}: {
  d: LigneDon;
  options: Options;
  fermer: () => void;
}) {
  return (
    <form
      action={async (donnees) => {
        await modifierDon(donnees);
        fermer();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="donId" value={d.id} />
      <Input
        name="donateur"
        defaultValue={d.donateur}
        required
        minLength={2}
        placeholder="Donateur"
        className="h-8 w-44 text-xs"
        aria-label="Donateur"
      />
      <Input
        name="cin"
        defaultValue={d.cin}
        placeholder="CIN"
        className="h-8 w-28 text-xs"
        aria-label="CIN du donateur"
      />
      <select
        name="nature"
        defaultValue={d.nature}
        className={CHAMP}
        aria-label="Nature du don"
      >
        {options.natures.map((n) => (
          <option key={n} value={n}>
            {options.libellesNature[n]}
          </option>
        ))}
      </select>
      <Input
        name="montant"
        type="number"
        min={0}
        step="0.001"
        defaultValue={d.montant ?? ""}
        placeholder="Montant DT"
        className="h-8 w-28 text-right text-xs"
        aria-label="Montant du don"
      />
      <Input
        name="descriptionNature"
        defaultValue={d.descriptionNature}
        placeholder="Bien donné (si en nature)"
        className="h-8 w-48 text-xs"
        aria-label="Description du bien"
      />
      <select
        name="origine"
        defaultValue={d.origine}
        className={CHAMP}
        aria-label="Origine du don"
      >
        {options.origines.map((o) => (
          <option key={o} value={o}>
            {options.libellesOrigine[o]}
          </option>
        ))}
      </select>
      <select
        name="provenance"
        defaultValue={d.provenance}
        className={CHAMP}
        aria-label="Provenance du don"
      >
        {options.provenances.map((p) => (
          <option key={p} value={p}>
            {options.libellesProvenance[p]}
          </option>
        ))}
      </select>
      <Input
        name="date"
        type="date"
        defaultValue={d.dateISO}
        required
        className="h-8 w-36 text-xs"
        aria-label="Date du don"
      />
      <Input
        name="objet"
        defaultValue={d.objet}
        placeholder="Objet du don"
        className="h-8 w-48 text-xs"
        aria-label="Objet du don"
      />
      <BoutonsCorrection fermer={fermer} />
    </form>
  );
}
