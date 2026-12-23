"use client";

import { useState } from "react";
import { Building2, Paperclip, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import {
  basculerVerificationFournisseur,
  evaluerFournisseur,
  modifierFournisseur,
  supprimerFournisseur,
} from "@/modules/tresorerie/actions/registres";
import {
  PiecesRegistre,
  type PieceVue,
} from "@/modules/tresorerie/components/pieces-registre";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Input } from "@/components/ui/input";
import {
  BoutonsCorrection,
  PanneauPieces,
} from "@/modules/tresorerie/components/ligne-registre";

/**
 * Registre des fournisseurs — fiche par fiche, corrigeable sur place.
 *
 * Un matricule fiscal se recopie de travers, et c'est précisément ce champ
 * que l'audit demande de vérifier avant tout engagement : le laisser faux
 * sans possibilité de le reprendre vidait le registre de son intérêt.
 *
 * Un fournisseur qui a déjà des factures reçues ne se supprime pas — l'action
 * serveur le refuse, parce que le registre doit garder la trace de qui a
 * engagé la structure. Le bouton n'est donc pas proposé.
 */

export type LigneFournisseur = {
  id: string;
  nom: string;
  adresse: string;
  matriculeFiscal: string;
  verifie: boolean;
  naturePrestation: string;
  evaluation: number | null;
  derniereCollaboration: string;
  nbFactures: number;
  pieces: PieceVue[];
};

type Ouverture = { id: string; mode: "corriger" | "pieces" } | null;

/** 3.5 → « 3,5 / 5 » */
const note = (n: number) => `${String(n).replace(".", ",")} / 5`;

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function ListeFournisseurs({
  lignes,
  peutEcrire,
}: {
  lignes: LigneFournisseur[];
  peutEcrire: boolean;
}) {
  const [ouvert, setOuvert] = useState<Ouverture>(null);

  const colonnes: ColonneTable<LigneFournisseur>[] = [
    {
      cle: "nom",
      libelle: "Fournisseur",
      rendu: (f) => (
        <span className="block truncate font-medium" title={f.adresse || f.nom}>
          {f.nom}
        </span>
      ),
      valeurTri: (f) => f.nom,
      valeurCsv: (f) => f.nom,
    },
    {
      cle: "nature",
      libelle: "Prestation",
      rendu: (f) => (
        <span className="block truncate text-muted-foreground" title={f.naturePrestation}>
          {f.naturePrestation || "—"}
        </span>
      ),
      valeurTri: (f) => f.naturePrestation,
      valeurCsv: (f) => f.naturePrestation,
    },
    {
      cle: "mf",
      libelle: "Matricule fiscal",
      rendu: (f) =>
        f.matriculeFiscal ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs">
            {f.matriculeFiscal}
            {f.verifie ? (
              <ShieldCheck size={13} className="text-success" aria-label="Vérifié" />
            ) : null}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Non renseigné</span>
        ),
      valeurTri: (f) => f.matriculeFiscal,
      valeurCsv: (f) => f.matriculeFiscal,
      className: "w-40",
    },
    {
      cle: "verifie",
      libelle: "Vérification",
      rendu: (f) =>
        peutEcrire ? (
          <form action={basculerVerificationFournisseur}>
            <input type="hidden" name="fournisseurId" value={f.id} />
            <button
              type="submit"
              title={f.verifie ? "Marquer non vérifié" : "Marquer vérifié"}
              className={`rounded-md px-2 py-0.5 text-xs transition-colors ${
                f.verifie
                  ? "text-success hover:bg-success/10"
                  : "text-warning hover:bg-warning/10"
              }`}
            >
              {f.verifie ? "Vérifié" : "À vérifier"}
            </button>
          </form>
        ) : (
          <span className={`text-xs ${f.verifie ? "text-success" : "text-warning"}`}>
            {f.verifie ? "Vérifié" : "À vérifier"}
          </span>
        ),
      valeurTri: (f) => (f.verifie ? 1 : 0),
      valeurCsv: (f) => (f.verifie ? "Vérifié" : "À vérifier"),
      className: "w-28",
    },
    {
      cle: "evaluation",
      libelle: "Note",
      alignement: "droite",
      rendu: (f) =>
        peutEcrire ? (
          // La clé suit la note : React réinitialise un formulaire après son
          // action, et sans remontage la liste revenait à l'ancienne valeur.
          <form
            key={`${f.id}-${f.evaluation}`}
            action={evaluerFournisseur}
            className="flex justify-end"
          >
            <input type="hidden" name="fournisseurId" value={f.id} />
            <select
              name="evaluation"
              defaultValue={f.evaluation ?? ""}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              aria-label={`Note de ${f.nom}`}
              className="h-7 rounded-md border border-transparent bg-transparent px-1 text-right text-xs tabular-nums hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="" disabled>
                —
              </option>
              {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => (
                <option key={n} value={n}>
                  {note(n)}
                </option>
              ))}
            </select>
          </form>
        ) : (
          <span className="text-xs tabular-nums">
            {f.evaluation !== null ? note(f.evaluation) : "—"}
          </span>
        ),
      valeurTri: (f) => f.evaluation ?? -1,
      valeurCsv: (f) => f.evaluation ?? "",
      className: "w-24",
    },
    {
      cle: "collaboration",
      libelle: "Dernière facture",
      rendu: (f) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {f.derniereCollaboration}
        </span>
      ),
      valeurCsv: (f) => f.derniereCollaboration,
      className: "w-28",
    },
    {
      cle: "pieces",
      libelle: "Pièces",
      rendu: (f) => (
        <button
          type="button"
          onClick={() => setOuvert({ id: f.id, mode: "pieces" })}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Paperclip size={13} aria-hidden />
          {f.pieces.length || "Ajouter"}
        </button>
      ),
      valeurTri: (f) => f.pieces.length,
      valeurCsv: (f) => f.pieces.length,
      className: "w-28",
    },
  ];

  return (
    <DataTable
      lignes={lignes}
      cleLigne={(f) => f.id}
      colonnes={colonnes}
      rechercheTexte={(f) =>
        `${f.nom} ${f.matriculeFiscal} ${f.naturePrestation} ${f.adresse}`
      }
      placeholderRecherche="Rechercher un fournisseur, un matricule"
      filtres={[
        {
          cle: "verifie",
          libelle: "Vérification",
          options: [
            { valeur: "non", libelle: "À vérifier" },
            { valeur: "oui", libelle: "Vérifié" },
          ],
          predicat: (f, v) => (v === "oui" ? f.verifie : !f.verifie),
        },
      ]}
      triInitial={{ cle: "nom", sens: 1 }}
      exportCsv={{ nomFichier: "fournisseurs" }}
      icone={<Building2 size={28} />}
      titreVide="Aucun fournisseur"
      edition={{
        cle: ouvert?.id ?? null,
        rendu: (f) =>
          ouvert?.mode === "corriger" ? (
            <FormulaireCorrection f={f} fermer={() => setOuvert(null)} />
          ) : (
            <PanneauPieces titre={f.nom} fermer={() => setOuvert(null)}>
              <PiecesRegistre
                registre="fournisseurs"
                ligneId={f.id}
                pieces={f.pieces}
                peutEcrire={peutEcrire}
              />
            </PanneauPieces>
          ),
      }}
      actionsEnColonne
      actionsLigne={
        peutEcrire
          ? (f) => (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger la fiche de ${f.nom}`}
                  onClick={() => setOuvert({ id: f.id, mode: "corriger" })}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                {f.nbFactures > 0 ? (
                  <span
                    title={`${f.nbFactures} facture(s) reçue(s) : la fiche se corrige mais ne se supprime pas.`}
                    className="flex h-7 w-7 cursor-not-allowed items-center justify-center text-muted-foreground/40"
                  >
                    <Trash2 size={14} aria-hidden />
                  </span>
                ) : (
                  <BoutonSupprimer
                    action={supprimerFournisseur}
                    champs={{ fournisseurId: f.id }}
                    objet={f.nom}
                  />
                )}
              </>
            )
          : undefined
      }
    />
  );
}

function FormulaireCorrection({
  f,
  fermer,
}: {
  f: LigneFournisseur;
  fermer: () => void;
}) {
  return (
    <form
      action={async (donnees) => {
        await modifierFournisseur(donnees);
        fermer();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="fournisseurId" value={f.id} />
      <Input
        name="nom"
        defaultValue={f.nom}
        required
        minLength={2}
        placeholder="Nom"
        className="h-8 w-44 text-xs"
        aria-label="Nom du fournisseur"
      />
      <Input
        name="matriculeFiscal"
        defaultValue={f.matriculeFiscal}
        placeholder="Matricule fiscal"
        className="h-8 w-40 font-mono text-xs"
        aria-label="Matricule fiscal"
      />
      <Input
        name="naturePrestation"
        defaultValue={f.naturePrestation}
        placeholder="Nature de la prestation"
        className="h-8 w-48 text-xs"
        aria-label="Nature de la prestation"
      />
      <Input
        name="adresse"
        defaultValue={f.adresse}
        placeholder="Adresse"
        className="h-8 w-48 text-xs"
        aria-label="Adresse"
      />
      <BoutonsCorrection fermer={fermer} />
    </form>
  );
}
