"use client";

import { useState } from "react";
import { Archive, Paperclip, Pencil } from "lucide-react";
import {
  majStatutChequeOuDette,
  modifierChequeOuDette,
  supprimerChequeOuDette,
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
 * Registre des chèques et dettes — une ligne par engagement.
 *
 * Le statut se changeait déjà d'un clic, mais rien d'autre : un numéro de
 * chèque mal saisi ou une échéance décalée obligeait à créer une seconde
 * ligne pour le même engagement, et le registre comptait double.
 */

export type LigneChequeDette = {
  id: string;
  type: string;
  tiers: string;
  montant: number;
  dateEmission: string;
  dateEmissionISO: string;
  dateEcheance: string;
  dateEcheanceISO: string;
  statut: string;
  reference: string;
  pieces: PieceVue[];
};

type Options = {
  types: readonly string[];
  libellesType: Record<string, string>;
  statuts: readonly string[];
  libellesStatut: Record<string, string>;
};

type Ouverture = { id: string; mode: "corriger" | "pieces" } | null;

const CHAMP =
  "h-8 rounded-md border border-border bg-card px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

const COULEUR_STATUT: Record<string, string> = {
  EN_COURS: "text-warning",
  SOLDE: "text-success",
  ANNULE: "text-muted-foreground",
};

export function ListeChequesDettes({
  lignes,
  options,
  peutEcrire,
}: {
  lignes: LigneChequeDette[];
  options: Options;
  peutEcrire: boolean;
}) {
  const [ouvert, setOuvert] = useState<Ouverture>(null);
  const aujourdhui = new Date().toISOString().slice(0, 10);

  const colonnes: ColonneTable<LigneChequeDette>[] = [
    {
      cle: "type",
      libelle: "Type",
      rendu: (l) => (
        <span className="block truncate text-xs text-muted-foreground">
          {options.libellesType[l.type]}
        </span>
      ),
      valeurTri: (l) => l.type,
      valeurCsv: (l) => options.libellesType[l.type],
      className: "w-28",
    },
    {
      cle: "tiers",
      libelle: "Tiers",
      rendu: (l) => (
        <span className="block truncate font-medium" title={[l.tiers, `émis le ${l.dateEmission}`, l.reference && `réf. ${l.reference}`].filter(Boolean).join(" · ")}>
          {l.tiers}
        </span>
      ),
      valeurTri: (l) => l.tiers,
      valeurCsv: (l) => l.tiers,
    },
    {
      cle: "emission",
      libelle: "Émission",
      rendu: (l) => <span className="whitespace-nowrap text-[13px] tabular-nums">{l.dateEmission}</span>,
      valeurTri: (l) => l.dateEmissionISO,
      valeurCsv: (l) => l.dateEmissionISO,
      exportSeulement: true,
    },
    {
      cle: "echeance",
      libelle: "Échéance",
      rendu: (l) => (
        <span
          className={`whitespace-nowrap text-[13px] tabular-nums ${
            l.statut === "EN_COURS" && l.dateEcheanceISO && l.dateEcheanceISO < aujourdhui
              ? "text-danger"
              : ""
          }`}
        >
          {l.dateEcheance || "—"}
        </span>
      ),
      valeurTri: (l) => l.dateEcheanceISO || "9999",
      valeurCsv: (l) => l.dateEcheanceISO,
      className: "w-32",
    },
    {
      cle: "montant",
      libelle: "Montant",
      alignement: "droite",
      rendu: (l) => <span className="whitespace-nowrap tabular-nums">{dt(l.montant)}</span>,
      valeurTri: (l) => l.montant,
      valeurCsv: (l) => l.montant.toFixed(3),
      className: "w-32",
    },
    {
      cle: "statut",
      libelle: "Statut",
      rendu: (l) =>
        peutEcrire ? (
          <form key={`${l.id}-${l.statut}`} action={majStatutChequeOuDette}>
            <input type="hidden" name="ligneId" value={l.id} />
            <select
              name="statut"
              defaultValue={l.statut}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              aria-label={`Statut de ${l.tiers}`}
              className={`h-7 rounded-md border border-transparent bg-transparent px-1 text-xs hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${COULEUR_STATUT[l.statut] ?? ""}`}
            >
              {options.statuts.map((st) => (
                <option key={st} value={st}>
                  {options.libellesStatut[st]}
                </option>
              ))}
            </select>
          </form>
        ) : (
          <span className={`text-xs ${COULEUR_STATUT[l.statut] ?? ""}`}>
            {options.libellesStatut[l.statut]}
          </span>
        ),
      valeurTri: (l) => l.statut,
      valeurCsv: (l) => options.libellesStatut[l.statut],
      className: "w-28",
    },
    {
      cle: "pieces",
      libelle: "Pièces",
      rendu: (l) => (
        <button
          type="button"
          onClick={() => setOuvert({ id: l.id, mode: "pieces" })}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Paperclip size={13} aria-hidden />
          {l.pieces.length || "Ajouter"}
        </button>
      ),
      valeurTri: (l) => l.pieces.length,
      valeurCsv: (l) => l.pieces.length,
      className: "w-28",
    },
  ];

  return (
    <DataTable
      lignes={lignes}
      cleLigne={(l) => l.id}
      colonnes={colonnes}
      rechercheTexte={(l) => `${l.tiers} ${l.reference}`}
      placeholderRecherche="Rechercher un tiers, une référence"
      filtres={[
        {
          cle: "type",
          libelle: "Type",
          options: options.types.map((t) => ({ valeur: t, libelle: options.libellesType[t] })),
          predicat: (l, v) => l.type === v,
        },
        {
          cle: "statut",
          libelle: "Statut",
          options: options.statuts.map((st) => ({ valeur: st, libelle: options.libellesStatut[st] })),
          predicat: (l, v) => l.statut === v,
        },
      ]}
      triInitial={{ cle: "echeance", sens: 1 }}
      exportCsv={{ nomFichier: "cheques-dettes" }}
      icone={<Archive size={28} />}
      titreVide="Aucune ligne"
      resume={(filtrees) => (
        <span className="tabular-nums">
          En cours{" "}
          {dt(filtrees.filter((l) => l.statut === "EN_COURS").reduce((s, l) => s + l.montant, 0))}
        </span>
      )}
      edition={{
        cle: ouvert?.id ?? null,
        rendu: (l) =>
          ouvert?.mode === "corriger" ? (
            <FormulaireCorrection l={l} options={options} fermer={() => setOuvert(null)} />
          ) : (
            <PanneauPieces titre={l.tiers} fermer={() => setOuvert(null)}>
              <PiecesRegistre
                registre="cheques-dettes"
                ligneId={l.id}
                pieces={l.pieces}
                peutEcrire={peutEcrire}
              />
            </PanneauPieces>
          ),
      }}
      actionsEnColonne
      actionsLigne={
        peutEcrire
          ? (l) => (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger la ligne de ${l.tiers}`}
                  onClick={() => setOuvert({ id: l.id, mode: "corriger" })}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                <BoutonSupprimer
                  action={supprimerChequeOuDette}
                  champs={{ ligneId: l.id }}
                  objet={`la ligne ${l.tiers}`}
                />
              </>
            )
          : undefined
      }
    />
  );
}

function FormulaireCorrection({
  l,
  options,
  fermer,
}: {
  l: LigneChequeDette;
  options: Options;
  fermer: () => void;
}) {
  return (
    <form
      action={async (donnees) => {
        await modifierChequeOuDette(donnees);
        fermer();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="ligneId" value={l.id} />
      <select
        name="type"
        defaultValue={l.type}
        className={CHAMP}
        aria-label="Type d'engagement"
      >
        {options.types.map((t) => (
          <option key={t} value={t}>
            {options.libellesType[t]}
          </option>
        ))}
      </select>
      <Input
        name="tiers"
        defaultValue={l.tiers}
        required
        minLength={2}
        placeholder="Tiers"
        className="h-8 w-44 text-xs"
        aria-label="Tiers"
      />
      <Input
        name="montant"
        type="number"
        min={0.01}
        step="0.001"
        defaultValue={l.montant}
        required
        className="h-8 w-28 text-right text-xs"
        aria-label="Montant"
      />
      <Input
        name="dateEmission"
        type="date"
        defaultValue={l.dateEmissionISO}
        required
        className="h-8 w-36 text-xs"
        aria-label="Date d'émission"
      />
      <Input
        name="dateEcheance"
        type="date"
        defaultValue={l.dateEcheanceISO}
        className="h-8 w-36 text-xs"
        aria-label="Échéance"
      />
      <select
        name="statut"
        defaultValue={l.statut}
        className={CHAMP}
        aria-label="Statut"
      >
        {options.statuts.map((st) => (
          <option key={st} value={st}>
            {options.libellesStatut[st]}
          </option>
        ))}
      </select>
      <Input
        name="reference"
        defaultValue={l.reference}
        placeholder="Référence"
        className="h-8 w-40 text-xs"
        aria-label="Référence"
      />
      <BoutonsCorrection fermer={fermer} />
    </form>
  );
}
