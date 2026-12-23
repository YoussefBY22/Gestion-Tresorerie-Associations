"use client";

import { useState } from "react";
import Link from "next/link";
import { Banknote, ExternalLink, Pencil } from "lucide-react";
import {
  modifierCotisation,
  supprimerCotisation,
} from "@/modules/tresorerie/actions/cotisations";
import { BoutonsCorrection } from "@/modules/tresorerie/components/ligne-registre";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Input } from "@/components/ui/input";
import { dt } from "@/lib/montants";

/**
 * Registre des cotisations, ligne par ligne.
 *
 * Le registre se remplit tout seul à l'encaissement — c'est sa qualité — mais
 * il restait en lecture seule, et une CIN mal recopiée au comptoir n'avait
 * alors aucune issue : il fallait supprimer la cotisation et tout ressaisir.
 * Or c'est ici le registre légal des adhérents (décret-loi n° 2011-88,
 * art. 8) : il se corrige, il ne se rejoue pas.
 *
 * L'âge n'est pas une colonne modifiable : il se calcule à partir de la date
 * de naissance. Un âge recopié devient faux au bout d'un an, et le registre
 * est justement ce qu'on présente des années plus tard.
 */

export type LigneCotisation = {
  id: string;
  membre: string;
  cin: string;
  nationalite: string;
  /** Calculé à l'affichage, jamais stocké. */
  age: number | null;
  dateNaissanceISO: string;
  profession: string;
  adresse: string;
  montant: number;
  payee: boolean;
  datePaiement: string;
  datePaiementISO: string;
  recu: { id: string; reference: string } | null;
};

const CHAMP =
  "h-8 rounded-md border border-border bg-card px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

/** Ce que le registre légal attend de chaque adhérent, au-delà du nom. */
const identiteIncomplete = (l: LigneCotisation) =>
  !l.cin || !l.nationalite || !l.dateNaissanceISO || !l.profession || !l.adresse;

const identite = (l: LigneCotisation) =>
  [
    l.nationalite,
    l.age !== null ? `${l.age} ans` : "",
    l.profession,
    l.adresse,
  ]
    .filter(Boolean)
    .join(" · ");

export function TableauCotisations({
  lignes,
  peutEcrire,
}: {
  lignes: LigneCotisation[];
  peutEcrire: boolean;
}) {
  const [enEdition, setEnEdition] = useState<string | null>(null);

  const colonnes: ColonneTable<LigneCotisation>[] = [
    {
      cle: "membre",
      libelle: "Membre",
      rendu: (l) => (
        <span className="block truncate font-medium" title={identite(l) || "Identité à compléter"}>
          {l.membre}
        </span>
      ),
      valeurTri: (l) => l.membre,
      valeurCsv: (l) => l.membre,
    },
    {
      cle: "cin",
      libelle: "CIN",
      rendu: (l) =>
        l.cin ? (
          <span className="font-mono text-xs">{l.cin}</span>
        ) : (
          <span className="text-xs text-warning">Manquante</span>
        ),
      valeurTri: (l) => l.cin,
      valeurCsv: (l) => l.cin,
      className: "w-28",
    },
    {
      cle: "identite",
      libelle: "Identité",
      rendu: (l) =>
        identiteIncomplete(l) ? (
          <span className="text-xs text-warning" title={identite(l) || undefined}>
            À compléter
          </span>
        ) : (
          <span className="block truncate text-xs text-muted-foreground" title={identite(l)}>
            {identite(l)}
          </span>
        ),
      valeurTri: (l) => (identiteIncomplete(l) ? 0 : 1),
      valeurCsv: (l) => (identiteIncomplete(l) ? "À compléter" : "Complète"),
    },
    { cle: "nationalite", libelle: "Nationalité", rendu: () => null, valeurCsv: (l) => l.nationalite, exportSeulement: true },
    { cle: "naissance", libelle: "Date de naissance", rendu: () => null, valeurCsv: (l) => l.dateNaissanceISO, exportSeulement: true },
    { cle: "profession", libelle: "Profession", rendu: () => null, valeurCsv: (l) => l.profession, exportSeulement: true },
    { cle: "domicile", libelle: "Domicile", rendu: () => null, valeurCsv: (l) => l.adresse, exportSeulement: true },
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
      cle: "paiement",
      libelle: "Payée le",
      rendu: (l) =>
        l.payee ? (
          <span className="whitespace-nowrap text-[13px] tabular-nums">{l.datePaiement}</span>
        ) : (
          <span className="text-xs text-warning">En attente</span>
        ),
      valeurTri: (l) => (l.payee ? l.datePaiementISO : ""),
      valeurCsv: (l) => (l.payee ? l.datePaiementISO : "En attente"),
      className: "w-32",
    },
    {
      cle: "recu",
      libelle: "Reçu",
      rendu: (l) =>
        l.recu ? (
          <span className="inline-flex items-center gap-1">
            <Link href={`/documents/${l.recu.id}`} className="font-mono text-xs hover:underline">
              {l.recu.reference}
            </Link>
            <a
              href={`/api/documents/${l.recu.id}/fichier`}
              target="_blank"
              rel="noreferrer"
              aria-label={`Ouvrir le PDF ${l.recu.reference}`}
              className="text-muted-foreground hover:text-foreground"
            >
              <ExternalLink size={12} />
            </a>
          </span>
        ) : l.payee ? (
          <Link href="/tresorerie/recus" className="text-xs text-primary hover:underline">
            À émettre
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
      valeurTri: (l) => l.recu?.reference ?? "",
      valeurCsv: (l) => l.recu?.reference ?? "",
      className: "w-36",
    },
  ];

  return (
    <DataTable
      lignes={lignes}
      cleLigne={(l) => l.id}
      colonnes={colonnes}
      rechercheTexte={(l) => `${l.membre} ${l.cin} ${l.recu?.reference ?? ""}`}
      placeholderRecherche="Rechercher un membre, une CIN"
      filtres={[
        {
          cle: "statut",
          libelle: "Paiement",
          options: [
            { valeur: "payee", libelle: "Payée" },
            { valeur: "attente", libelle: "En attente" },
          ],
          predicat: (l, v) => (v === "payee" ? l.payee : !l.payee),
        },
        {
          cle: "recu",
          libelle: "Reçu",
          options: [
            { valeur: "emis", libelle: "Reçu émis" },
            { valeur: "aemettre", libelle: "À émettre" },
          ],
          predicat: (l, v) => (v === "emis" ? Boolean(l.recu) : l.payee && !l.recu),
        },
        {
          cle: "identite",
          libelle: "Identité",
          options: [{ valeur: "incomplete", libelle: "À compléter" }],
          predicat: (l) => identiteIncomplete(l),
        },
      ]}
      triInitial={{ cle: "membre", sens: 1 }}
      exportCsv={{ nomFichier: "registre-cotisations" }}
      icone={<Banknote size={28} />}
      titreVide="Aucune cotisation"
      resume={(filtrees) => (
        <span className="tabular-nums">
          Encaissé {dt(filtrees.filter((l) => l.payee).reduce((s, l) => s + l.montant, 0))}
        </span>
      )}
      edition={
        peutEcrire
          ? {
              cle: enEdition,
              rendu: (l) => <FormulaireCorrection l={l} fermer={() => setEnEdition(null)} />,
            }
          : undefined
      }
      actionsEnColonne
      actionsLigne={
        peutEcrire
          ? (l) => (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger la cotisation de ${l.membre}`}
                  onClick={() => setEnEdition(l.id)}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                <BoutonSupprimer
                  action={supprimerCotisation}
                  champs={{ cotisationId: l.id }}
                  objet={`la cotisation de ${l.membre}`}
                />
              </>
            )
          : undefined
      }
    />
  );
}

function FormulaireCorrection({ l, fermer }: { l: LigneCotisation; fermer: () => void }) {
  return (
    <form
      action={async (donnees) => {
        await modifierCotisation(donnees);
        fermer();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="cotisationId" value={l.id} />
      <Input
        name="nom"
        defaultValue={l.membre}
        required
        placeholder="Nom et prénom"
        className="h-8 w-44 text-xs"
        aria-label="Nom et prénom"
      />
      <Input
        name="cin"
        defaultValue={l.cin}
        placeholder="CIN"
        className="h-8 w-28 text-xs"
        aria-label="Numéro de CIN"
      />
      <Input
        name="nationalite"
        defaultValue={l.nationalite}
        placeholder="Nationalité"
        className="h-8 w-32 text-xs"
        aria-label="Nationalité"
      />
      <Input
        name="dateNaissance"
        type="date"
        defaultValue={l.dateNaissanceISO}
        className="h-8 w-36 text-xs"
        aria-label="Date de naissance"
      />
      <Input
        name="profession"
        defaultValue={l.profession}
        placeholder="Profession"
        className="h-8 w-36 text-xs"
        aria-label="Profession"
      />
      <Input
        name="adresse"
        defaultValue={l.adresse}
        placeholder="Domicile"
        className="h-8 w-48 text-xs"
        aria-label="Domicile"
      />
      <Input
        name="montant"
        type="number"
        step="0.001"
        min="0"
        defaultValue={l.montant}
        required
        className="h-8 w-24 text-right text-xs"
        aria-label="Montant"
      />
      <Input
        name="datePaiement"
        type="date"
        defaultValue={l.datePaiementISO}
        className="h-8 w-36 text-xs"
        aria-label="Date de paiement"
      />
      <select
        name="payee"
        defaultValue={l.payee ? "true" : "false"}
        className={CHAMP}
        aria-label="Statut du paiement"
      >
        <option value="true">Payée</option>
        <option value="false">En attente</option>
      </select>
      <BoutonsCorrection fermer={fermer} />
    </form>
  );
}
