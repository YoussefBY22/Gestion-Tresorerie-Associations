"use client";

import { useState, useTransition } from "react";
import { Ban, ExternalLink, PackageCheck, ShoppingCart } from "lucide-react";
import {
  annulerBonCommande,
  receptionnerBonCommande,
} from "@/modules/tresorerie/actions/bons-commande";
import { totauxBonCommande } from "@/modules/tresorerie/services/bon-commande";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dt } from "@/lib/montants";

/**
 * Registre des bons de commande.
 *
 * Un bon émis engage la dépense jusqu'à sa réception : c'est ce qui fait de
 * l'engagé un chiffre fiable. Réceptionner et annuler se font depuis la
 * ligne ; l'annulation demande un motif, parce qu'un bon annulé sans raison
 * laisse un trou inexplicable dans la numérotation.
 */

export type BonCommandeLigne = {
  id: string;
  numero: string;
  fournisseur: string;
  objet: string;
  lignes: { designation: string; quantite: number; prixUnitaire: number }[];
  tauxTVA: number;
  sectionBudget?: string | null;
  statut: string;
  emission: string;
  livraisonPrevue?: string | null;
  motifAnnulation?: string | null;
  documentId: string | null;
  enRetard: boolean;
};

const LIBELLE_STATUT: Record<string, string> = {
  EMIS: "Engagé",
  RECEPTIONNE: "Réceptionné",
  ANNULE: "Annulé",
};

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40";

const ttc = (b: BonCommandeLigne) => totauxBonCommande(b.lignes, b.tauxTVA).totalTTC;

export function TableauBonsCommande({
  bons,
  peutEcrire,
}: {
  bons: BonCommandeLigne[];
  peutEcrire: boolean;
}) {
  const [annulation, setAnnulation] = useState<string | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  function agir(bon: BonCommandeLigne, action: "receptionner" | "annuler", motif = "") {
    setRetour(null);
    demarrer(async () => {
      const donnees = new FormData();
      donnees.set("bonId", bon.id);
      if (action === "annuler") donnees.set("motif", motif);
      try {
        const r =
          action === "receptionner"
            ? await receptionnerBonCommande(donnees)
            : await annulerBonCommande(donnees);
        setRetour(r);
        if (r.ok) setAnnulation(null);
      } catch (err) {
        setRetour({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  const colonnes: ColonneTable<BonCommandeLigne>[] = [
    {
      cle: "numero",
      libelle: "N°",
      rendu: (b) => (
        <span className="font-mono text-xs" title={`Émis le ${b.emission}`}>
          {b.numero}
        </span>
      ),
      valeurTri: (b) => b.numero,
      valeurCsv: (b) => b.numero,
      className: "w-28",
    },
    {
      cle: "fournisseur",
      libelle: "Fournisseur",
      rendu: (b) => (
        <span className="block truncate font-medium" title={b.fournisseur}>
          {b.fournisseur}
        </span>
      ),
      valeurTri: (b) => b.fournisseur,
      valeurCsv: (b) => b.fournisseur,
    },
    {
      cle: "objet",
      libelle: "Objet",
      rendu: (b) => (
        <span
          className="block truncate text-muted-foreground"
          title={[b.objet, b.sectionBudget, b.motifAnnulation && `motif : ${b.motifAnnulation}`]
            .filter(Boolean)
            .join(" · ")}
        >
          {b.objet}
        </span>
      ),
      valeurCsv: (b) => b.objet,
    },
    {
      cle: "section",
      libelle: "Imputation",
      rendu: () => null,
      valeurCsv: (b) => b.sectionBudget ?? "",
      exportSeulement: true,
    },
    {
      cle: "livraison",
      libelle: "Livraison",
      rendu: (b) => (
        <span
          className={`whitespace-nowrap text-[13px] tabular-nums ${
            b.statut === "EMIS" && b.enRetard ? "text-danger" : ""
          }`}
        >
          {b.livraisonPrevue ?? "—"}
        </span>
      ),
      valeurCsv: (b) => b.livraisonPrevue ?? "",
      className: "w-32",
    },
    {
      cle: "montant",
      libelle: "Montant TTC",
      alignement: "droite",
      rendu: (b) => <span className="whitespace-nowrap tabular-nums">{dt(ttc(b))}</span>,
      valeurTri: (b) => ttc(b),
      valeurCsv: (b) => ttc(b).toFixed(3),
      className: "w-36",
    },
    {
      cle: "statut",
      libelle: "Statut",
      rendu: (b) => (
        <span
          className={`text-xs ${
            b.statut === "EMIS"
              ? b.enRetard
                ? "text-danger"
                : "text-warning"
              : b.statut === "RECEPTIONNE"
                ? "text-success"
                : "text-muted-foreground"
          }`}
        >
          {b.statut === "EMIS" && b.enRetard ? "En retard" : (LIBELLE_STATUT[b.statut] ?? b.statut)}
        </span>
      ),
      valeurTri: (b) => b.statut,
      valeurCsv: (b) => LIBELLE_STATUT[b.statut] ?? b.statut,
      className: "w-28",
    },
  ];

  return (
    <div className="space-y-3">
      {retour ? (
        <p
          role="status"
          className={`rounded-lg px-3 py-2 text-[13px] ${
            retour.ok ? "bg-success/10 text-success" : "border border-danger/40 bg-danger/5 text-danger"
          }`}
        >
          {retour.message}
        </p>
      ) : null}
      <DataTable
        lignes={bons}
        cleLigne={(b) => b.id}
        colonnes={colonnes}
        rechercheTexte={(b) => `${b.numero} ${b.fournisseur} ${b.objet} ${b.sectionBudget ?? ""}`}
        placeholderRecherche="Rechercher un bon, un fournisseur"
        filtres={[
          {
            cle: "statut",
            libelle: "Statut",
            options: [
              ...Object.entries(LIBELLE_STATUT).map(([valeur, libelle]) => ({ valeur, libelle })),
              { valeur: "RETARD", libelle: "Livraison en retard" },
            ],
            predicat: (b, v) => (v === "RETARD" ? b.statut === "EMIS" && Boolean(b.enRetard) : b.statut === v),
          },
        ]}
        triInitial={{ cle: "numero", sens: -1 }}
        exportCsv={{ nomFichier: "bons-de-commande" }}
        icone={<ShoppingCart size={28} />}
        titreVide="Aucun bon de commande"
        descriptionVide="Un bon émis compte comme engagé jusqu'à sa réception."
        resume={(filtrees) => (
          <span className="tabular-nums">
            Engagé {dt(filtrees.filter((b) => b.statut === "EMIS").reduce((s, b) => s + ttc(b), 0))}
          </span>
        )}
        edition={{
          cle: annulation,
          rendu: (b) => (
            <Annulation
              bon={b}
              enCours={enCours}
              confirmer={(motif) => agir(b, "annuler", motif)}
              fermer={() => setAnnulation(null)}
            />
          ),
        }}
        actionsEnColonne
        actionsLigne={(b) => (
          <>
            {b.documentId ? (
              <a
                href={`/api/documents/${b.documentId}/fichier`}
                target="_blank"
                rel="noopener noreferrer"
                title="Ouvrir le bon"
                aria-label={`Ouvrir le bon ${b.numero}`}
                className={ICONE}
              >
                <ExternalLink size={14} />
              </a>
            ) : null}
            {peutEcrire && b.statut === "EMIS" ? (
              <>
                <button
                  type="button"
                  title="Réceptionner"
                  aria-label={`Réceptionner le bon ${b.numero}`}
                  disabled={enCours}
                  onClick={() => agir(b, "receptionner")}
                  className={ICONE}
                >
                  <PackageCheck size={14} />
                </button>
                <button
                  type="button"
                  title="Annuler la commande"
                  aria-label={`Annuler le bon ${b.numero}`}
                  onClick={() => setAnnulation(b.id)}
                  className={`${ICONE} hover:text-danger`}
                >
                  <Ban size={14} />
                </button>
              </>
            ) : null}
          </>
        )}
      />
    </div>
  );
}

function Annulation({
  bon,
  enCours,
  confirmer,
  fermer,
}: {
  bon: BonCommandeLigne;
  enCours: boolean;
  confirmer: (motif: string) => void;
  fermer: () => void;
}) {
  const [motif, setMotif] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Annuler {bon.numero}</span>
      <Input
        autoFocus
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
        placeholder="Motif : commande non livrée, erreur de référence…"
        aria-label={`Motif d'annulation de ${bon.numero}`}
        className="h-8 min-w-56 flex-1 text-xs"
      />
      <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={fermer}>
        Revenir
      </Button>
      <Button
        type="button"
        size="sm"
        variant="danger"
        className="h-8 text-xs"
        disabled={enCours || motif.trim().length < 5}
        onClick={() => confirmer(motif)}
      >
        {enCours ? "Annulation…" : "Annuler la commande"}
      </Button>
    </div>
  );
}
