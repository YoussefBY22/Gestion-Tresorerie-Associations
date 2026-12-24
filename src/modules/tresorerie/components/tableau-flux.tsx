"use client";

import { useState } from "react";
import { Check, CircleAlert, Paperclip, Pencil, TriangleAlert } from "lucide-react";
import {
  modifierFlux,
  supprimerFlux,
  lierJustificatif,
} from "@/modules/tresorerie/actions/tresorerie";
import {
  COMPTES,
  LIBELLES_COMPTE,
  LIBELLES_MODE_PAIEMENT,
  LIBELLES_TYPE_FLUX,
} from "@/modules/tresorerie/services/caisse";
import {
  alerteEspeces,
  PLAFOND_ESPECES_DT,
} from "@/modules/tresorerie/services/conformite-especes";
import { AlerteEspeces } from "@/modules/tresorerie/components/formulaire-flux";
import { DataTable, type ColonneTable, type FiltreTable } from "@/components/ui/data-table";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Input } from "@/components/ui/input";
import { dt } from "@/lib/montants";
import { cn } from "@/lib/utils";

/**
 * Journal des opérations — consultation et correction sur place.
 *
 * Toutes les opérations de l'exercice sont chargées : la liste s'en tenait
 * aux cent plus récentes, sans le dire, et la cent-unième disparaissait de
 * l'écran tout en restant dans les comptes. La pagination se fait ici, côté
 * navigateur — quelques centaines de lignes par exercice ne pèsent rien.
 *
 * Une opération se corrige dans sa propre ligne : la ligne bascule en
 * saisie, on valide, elle redevient du texte.
 *
 * Les sorties ne sont plus en rouge. Une dépense est une écriture normale ;
 * le rouge est réservé à ce qui demande une action — ici, un paiement en
 * espèces au-delà du plafond légal.
 */

export type FluxVue = {
  id: string;
  type: string;
  montant: number;
  date: string;
  dateISO: string;
  tiers: string;
  modePaiement: string;
  categorie: string;
  compte: string;
  justificatifRef: string;
  /** Adresse du PDF joint à la saisie, s'il y en a un. */
  pieceUrl?: string | null;
  notes: string;
};

const CHAMP =
  "h-8 rounded-md border border-border bg-card px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" });

function libelleCompte(code: string): string {
  // « Compte bancaire » est trop long pour une colonne étroite.
  return code === "BANQUE" ? "Banque" : (LIBELLES_COMPTE[code as "CAISSE"] ?? code);
}

function horsPlafond(f: FluxVue) {
  return alerteEspeces({
    type: f.type === "DECAISSEMENT" ? "DECAISSEMENT" : "ENCAISSEMENT",
    modePaiement: f.modePaiement,
    montant: f.montant,
  });
}

export function TableauFlux({
  flux,
  categories,
  typesFlux,
  modesPaiement,
  peutEcrire,
  recherche,
  filtresInitiaux,
}: {
  flux: FluxVue[];
  categories: string[];
  typesFlux: readonly string[];
  modesPaiement: readonly string[];
  peutEcrire: boolean;
  recherche?: string;
  filtresInitiaux?: Record<string, string>;
}) {
  const [enEdition, setEnEdition] = useState<string | null>(null);
  const [pieceEnSaisie, setPieceEnSaisie] = useState<string | null>(null);

  const colonnes: ColonneTable<FluxVue>[] = [
    {
      cle: "date",
      libelle: "Date",
      rendu: (f) => (
        <span className="text-muted-foreground tabular-nums" title={DATE_LONGUE.format(new Date(f.dateISO))}>
          {DATE_COURTE.format(new Date(f.dateISO))}
        </span>
      ),
      valeurTri: (f) => f.dateISO,
      valeurCsv: (f) => f.dateISO,
      className: "w-24",
    },
    {
      cle: "tiers",
      libelle: "Tiers",
      rendu: (f) => (
        <span className="font-medium" title={f.tiers}>
          {f.tiers}
        </span>
      ),
      valeurTri: (f) => f.tiers.toLowerCase(),
      valeurCsv: (f) => f.tiers,
    },
    {
      cle: "categorie",
      libelle: "Catégorie",
      rendu: (f) => (
        <span className="text-muted-foreground" title={f.categorie}>
          {f.categorie}
        </span>
      ),
      valeurTri: (f) => f.categorie.toLowerCase(),
      valeurCsv: (f) => f.categorie,
    },
    {
      cle: "compte",
      libelle: "Compte",
      rendu: (f) => (
        <span className="text-muted-foreground">
          {libelleCompte(f.compte)}
          <span className="text-muted-foreground/60">
            {" · "}
            {LIBELLES_MODE_PAIEMENT[f.modePaiement] ?? f.modePaiement}
          </span>
        </span>
      ),
      valeurCsv: (f) => `${libelleCompte(f.compte)} · ${LIBELLES_MODE_PAIEMENT[f.modePaiement] ?? f.modePaiement}`,
    },
    {
      cle: "montant",
      libelle: "Montant",
      alignement: "droite",
      rendu: (f) => {
        const alerte = horsPlafond(f);
        const entree = f.type === "ENCAISSEMENT";
        return (
          <span
            className={cn(
              "inline-flex items-center justify-end gap-1.5 font-medium",
              alerte ? "text-danger" : entree ? "text-success" : "text-foreground"
            )}
            title={alerte ? `${alerte.motif} ${alerte.consigne}` : undefined}
          >
            {alerte ? <TriangleAlert size={13} aria-label={`Espèces au-delà de ${PLAFOND_ESPECES_DT} DT`} /> : null}
            {entree ? "+" : "\u2212"}
            {dt(f.montant)}
          </span>
        );
      },
      valeurTri: (f) => (f.type === "ENCAISSEMENT" ? f.montant : -f.montant),
      valeurCsv: (f) => (f.type === "ENCAISSEMENT" ? f.montant : -f.montant),
      className: "w-40",
    },
    {
      cle: "piece",
      libelle: "Pièce",
      rendu: (f) => {
        if (f.pieceUrl) {
          return (
            <a
              href={f.pieceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`Ouvrir la pièce : ${f.justificatifRef}`}
              className="inline-flex max-w-[9rem] items-center gap-1 text-primary hover:underline"
            >
              <Paperclip size={13} className="shrink-0" aria-hidden />
              <span className="truncate">{f.justificatifRef || "Pièce"}</span>
            </a>
          );
        }
        if (f.justificatifRef) {
          return (
            <span className="inline-flex max-w-[9rem] items-center gap-1 text-muted-foreground" title={f.justificatifRef}>
              <Paperclip size={13} className="shrink-0" aria-hidden />
              <span className="truncate">{f.justificatifRef}</span>
            </span>
          );
        }
        if (peutEcrire && pieceEnSaisie === f.id) {
          return (
            <form
              action={async (donnees) => {
                await lierJustificatif(f.id, donnees);
                setPieceEnSaisie(null);
              }}
              className="flex items-center gap-1"
            >
              <Input
                name="justificatifRef"
                required
                autoFocus
                placeholder="Lien ou n° de pièce"
                aria-label="Lien ou numéro de la pièce"
                onKeyDown={(e) => e.key === "Escape" && setPieceEnSaisie(null)}
                className="h-7 w-36 text-xs"
              />
              <button
                type="submit"
                aria-label="Lier la pièce"
                className="flex h-7 w-7 items-center justify-center rounded-md text-success hover:bg-success/10"
              >
                <Check size={14} />
              </button>
            </form>
          );
        }
        return peutEcrire ? (
          <button
            type="button"
            onClick={() => setPieceEnSaisie(f.id)}
            className="inline-flex items-center gap-1 text-warning hover:underline"
          >
            <CircleAlert size={13} aria-hidden />
            Manquante
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-warning">
            <CircleAlert size={13} aria-hidden />
            Manquante
          </span>
        );
      },
      valeurCsv: (f) => f.justificatifRef,
      className: "w-40",
    },
  ];

  const filtres: FiltreTable<FluxVue>[] = [
    {
      cle: "sens",
      libelle: "Sens",
      options: [
        { valeur: "ENCAISSEMENT", libelle: "Entrées" },
        { valeur: "DECAISSEMENT", libelle: "Sorties" },
      ],
      predicat: (f, v) => f.type === v,
    },
    {
      cle: "compte",
      libelle: "Compte",
      options: COMPTES.map((c) => ({ valeur: c, libelle: libelleCompte(c) })),
      predicat: (f, v) => f.compte === v,
    },
    {
      cle: "categorie",
      libelle: "Catégorie",
      options: [...new Set([...categories, ...flux.map((f) => f.categorie)])]
        .sort((a, b) => a.localeCompare(b, "fr"))
        .map((c) => ({ valeur: c, libelle: c })),
      predicat: (f, v) => f.categorie === v,
    },
    {
      cle: "piece",
      libelle: "Pièce",
      options: [
        { valeur: "manquante", libelle: "Pièce manquante" },
        { valeur: "jointe", libelle: "Pièce jointe" },
      ],
      predicat: (f, v) => (v === "manquante" ? !f.justificatifRef : Boolean(f.justificatifRef)),
    },
  ];

  return (
    <DataTable
      rechercheInitiale={recherche}
      filtresInitiaux={filtresInitiaux}
      surClicLigne={peutEcrire ? (f) => setEnEdition(f.id) : undefined}
      lignes={flux}
      cleLigne={(f) => f.id}
      colonnes={colonnes}
      filtres={filtres}
      cleMemoire="operations"
      triInitial={{ cle: "date", sens: -1 }}
      rechercheTexte={(f) => `${f.tiers} ${f.categorie} ${f.justificatifRef} ${f.notes}`}
      placeholderRecherche="Rechercher un tiers, une catégorie"
      exportCsv={{ nomFichier: "operations.csv" }}
      titreVide="Aucune opération"
      descriptionVide="Les entrées et sorties de l'exercice s'afficheront ici."
      resume={(lignes) => {
        const entrees = lignes.filter((f) => f.type === "ENCAISSEMENT").reduce((s, f) => s + f.montant, 0);
        const sorties = lignes.filter((f) => f.type !== "ENCAISSEMENT").reduce((s, f) => s + f.montant, 0);
        return (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">Entrées</dt>
              <dd className="font-medium tabular-nums text-success">+{dt(entrees)}</dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">Sorties</dt>
              <dd className="font-medium tabular-nums">{"\u2212"}{dt(sorties)}</dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="text-muted-foreground">Net</dt>
              <dd className={cn("font-medium tabular-nums", entrees - sorties < 0 && "text-danger")}>
                {entrees - sorties < 0 ? "\u2212" : "+"}
                {dt(Math.abs(entrees - sorties))}
              </dd>
            </div>
          </dl>
        );
      }}
      edition={
        peutEcrire
          ? {
              cle: enEdition,
              rendu: (f) => (
                <FormulaireCorrection
                  flux={f}
                  categories={categories}
                  typesFlux={typesFlux}
                  modesPaiement={modesPaiement}
                  fermer={() => setEnEdition(null)}
                />
              ),
            }
          : undefined
      }
      actionsEnColonne
      actionsLigne={
        peutEcrire
          ? (f) => (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger l'opération ${f.tiers}`}
                  onClick={() => setEnEdition(f.id)}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Pencil size={14} />
                </button>
                <BoutonSupprimer
                  action={supprimerFlux}
                  champs={{ fluxId: f.id }}
                  objet={`l'opération ${f.tiers}`}
                  consequence="Part à la corbeille, restaurable 30 jours. Une cotisation encaissée par cette opération part avec elle."
                />
              </>
            )
          : undefined
      }
    />
  );
}

/** Une opération en cours de correction, avec l'alerte espèces à la frappe. */
function FormulaireCorrection({
  flux: f,
  categories,
  typesFlux,
  modesPaiement,
  fermer,
}: {
  flux: FluxVue;
  categories: string[];
  typesFlux: readonly string[];
  modesPaiement: readonly string[];
  fermer: () => void;
}) {
  const [type, setType] = useState(f.type);
  const [montant, setMontant] = useState(String(f.montant));
  const [modePaiement, setModePaiement] = useState(f.modePaiement);

  const alerte = alerteEspeces({
    type: type === "DECAISSEMENT" ? "DECAISSEMENT" : "ENCAISSEMENT",
    modePaiement,
    montant: Number(montant) || 0,
  });

  return (
    <form
      action={async (donnees) => {
        await modifierFlux(donnees);
        fermer();
      }}
      onKeyDown={(e) => e.key === "Escape" && fermer()}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="fluxId" value={f.id} />
      <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={CHAMP} aria-label="Sens">
        {typesFlux.map((t) => (
          <option key={t} value={t}>
            {LIBELLES_TYPE_FLUX[t] ?? t}
          </option>
        ))}
      </select>
      <Input name="date" type="date" defaultValue={f.dateISO} aria-label="Date" className="h-8 w-36 text-xs" />
      <Input name="tiers" defaultValue={f.tiers} required aria-label="Tiers" className="h-8 w-44 text-xs" placeholder="Tiers" />
      <select name="categorie" defaultValue={f.categorie} required className={CHAMP} aria-label="Catégorie">
        {categories.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <Input
        name="montant"
        type="number"
        step="0.001"
        min="0.001"
        value={montant}
        onChange={(e) => setMontant(e.target.value)}
        required
        aria-label="Montant"
        className="h-8 w-28 text-right text-xs tabular-nums"
      />
      <select
        name="modePaiement"
        value={modePaiement}
        onChange={(e) => setModePaiement(e.target.value)}
        className={CHAMP}
        aria-label="Mode de paiement"
      >
        {modesPaiement.map((m) => (
          <option key={m} value={m}>
            {LIBELLES_MODE_PAIEMENT[m] ?? m}
          </option>
        ))}
      </select>
      <select name="compte" defaultValue={f.compte} className={CHAMP} aria-label="Compte">
        {COMPTES.map((c) => (
          <option key={c} value={c}>
            {libelleCompte(c)}
          </option>
        ))}
      </select>
      <Input
        name="justificatifRef"
        defaultValue={f.justificatifRef}
        placeholder="Pièce"
        aria-label="Pièce justificative"
        className="h-8 w-40 text-xs"
      />
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={fermer}
          className="h-8 rounded-md px-3 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Annuler
        </button>
        <button
          type="submit"
          className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          Enregistrer
        </button>
      </div>
      {alerte ? (
        <div className="w-full">
          <AlerteEspeces motif={alerte.motif} consigne={alerte.consigne} />
        </div>
      ) : null}
    </form>
  );
}
