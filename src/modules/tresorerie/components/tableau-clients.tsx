"use client";

import { useRef, useState } from "react";
import { ExternalLink, FileText, Lock, Paperclip, Pencil, Users, X } from "lucide-react";
import {
  deposerPieceClient,
  majFicheClient,
  supprimerFicheClient,
  supprimerPieceClient,
} from "@/modules/tresorerie/actions/registres-clients";
import { majAffaire } from "@/modules/tresorerie/actions/affaires";
import {
  LIBELLES_STATUT_PROJET,
  STATUTS_PROJET,
} from "@/modules/base/constantes";
import {
  BoutonsCorrection,
  PanneauPieces,
} from "@/modules/tresorerie/components/ligne-registre";
import { DataTable, type ColonneTable } from "@/components/ui/data-table";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Champ, Liste } from "@/components/ui/champ";
import { confirmerAvantEnvoi } from "@/components/ui/confirmation";
import { dt as dtCommun } from "@/lib/montants";

/**
 * Registre des clients, ligne par ligne.
 *
 * Tout se corrige ici, à une exception près : la **créance** porte un
 * cadenas, parce qu'elle se déduit des factures émises et non encaissées. La
 * saisir à la main la ferait contredire le journal au premier encaissement.
 *
 * Le **montant convenu**, en revanche, se modifie : il n'existe plus de
 * module commercial qui le détiendrait, et un avenant signé doit pouvoir
 * être reporté. La correction est journalisée avec l'ancienne valeur, ce qui
 * permet de comprendre plus tard pourquoi le reste à facturer a changé.
 */

export type DocumentProjet = { id: string; reference: string } | null;

export type LigneClient = {
  projetId: string;
  client: string;
  projet: string;
  statut: string;
  caSigne: number | null;
  /** Reste dû, calculé depuis les factures — jamais saisi. */
  creance: number | null;
  contact: string;
  email: string;
  telephone: string;
  adresse: string;
  matriculeFiscal: string;
  tranche1: number | null;
  tranche2: number | null;
  notes: string;
  aFiche: boolean;
  pieces: { id: string; nom: string; libelle: string }[];
  /** Contrat et bon de livraison émis par le moteur de documents. */
  contrat?: DocumentProjet;
  livrable?: DocumentProjet;
};

type Ouverture = { id: string; mode: "corriger" | "pieces" } | null;

/** Un montant absent s'écrit « — », pas « 0 DT » : zéro serait une information. */
function dt(n: number | null): string {
  return n === null ? "—" : dtCommun(n);
}

const CHAMP = "h-9 text-sm";

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function TableauClients({
  lignes,
  peutEcrire,
}: {
  lignes: LigneClient[];
  peutEcrire: boolean;
}) {
  const [ouvert, setOuvert] = useState<Ouverture>(null);

  const colonnes: ColonneTable<LigneClient>[] = [
    {
      cle: "client",
      libelle: "Client",
      rendu: (l) => (
        <span
          className="block truncate font-medium"
          title={[l.client, l.contact, l.email, l.telephone].filter(Boolean).join(" · ")}
        >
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
      cle: "statut",
      libelle: "Statut",
      rendu: (l) => (
        <span className="text-xs text-muted-foreground">
          {LIBELLES_STATUT_PROJET[l.statut] ?? l.statut}
        </span>
      ),
      valeurTri: (l) => l.statut,
      valeurCsv: (l) => LIBELLES_STATUT_PROJET[l.statut] ?? l.statut,
      className: "w-24",
    },
    // Le contact passe à l'infobulle du client et à l'export : trois
    // colonnes de texte côte à côte n'en laissaient lire aucune.
    {
      cle: "contact",
      libelle: "Contact",
      rendu: () => null,
      valeurCsv: (l) => l.contact,
      exportSeulement: true,
    },
    {
      cle: "coordonnees",
      libelle: "Coordonnées",
      rendu: () => null,
      valeurCsv: (l) => [l.email, l.telephone].filter(Boolean).join(" · "),
      exportSeulement: true,
    },
    {
      cle: "convenu",
      libelle: "Convenu",
      alignement: "droite",
      rendu: (l) => <span className="whitespace-nowrap tabular-nums">{dt(l.caSigne)}</span>,
      valeurTri: (l) => l.caSigne ?? 0,
      valeurCsv: (l) => (l.caSigne ?? 0).toFixed(3),
      className: "w-36",
    },
    {
      cle: "tranche1",
      libelle: "1re tranche",
      rendu: () => null,
      valeurCsv: (l) => (l.tranche1 ?? 0).toFixed(3),
      exportSeulement: true,
    },
    {
      cle: "tranche2",
      libelle: "2e tranche",
      rendu: () => null,
      valeurCsv: (l) => (l.tranche2 ?? 0).toFixed(3),
      exportSeulement: true,
    },
    {
      cle: "creance",
      libelle: "Reste dû",
      alignement: "droite",
      rendu: (l) => (
        <span
          title="Déduit des factures émises et non encaissées : ne se saisit pas."
          className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${
            l.creance && l.creance > 0 ? "text-danger" : "text-muted-foreground"
          }`}
        >
          <Lock size={11} aria-hidden className="opacity-50" />
          {dt(l.creance)}
        </span>
      ),
      valeurTri: (l) => l.creance ?? 0,
      valeurCsv: (l) => (l.creance ?? 0).toFixed(3),
      className: "w-36",
    },
    {
      cle: "pieces",
      libelle: "Pièces",
      rendu: (l) => {
        const total = l.pieces.length + (l.contrat ? 1 : 0) + (l.livrable ? 1 : 0);
        return (
          <button
            type="button"
            onClick={() => setOuvert({ id: l.projetId, mode: "pieces" })}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Paperclip size={13} aria-hidden />
            {total || "Ajouter"}
          </button>
        );
      },
      valeurTri: (l) => l.pieces.length,
      valeurCsv: (l) => l.pieces.length,
      className: "w-28",
    },
  ];

  return (
    <DataTable
      lignes={lignes}
      cleLigne={(l) => l.projetId}
      colonnes={colonnes}
      rechercheTexte={(l) => `${l.client} ${l.projet} ${l.contact} ${l.email} ${l.matriculeFiscal}`}
      placeholderRecherche="Rechercher un client, un projet"
      filtres={[
        {
          cle: "statut",
          libelle: "Statut",
          options: STATUTS_PROJET.map((st) => ({
            valeur: st,
            libelle: LIBELLES_STATUT_PROJET[st] ?? st,
          })),
          predicat: (l, v) => l.statut === v,
        },
        {
          cle: "reste",
          libelle: "Reste dû",
          options: [
            { valeur: "oui", libelle: "Avec reste dû" },
            { valeur: "non", libelle: "Soldé" },
          ],
          predicat: (l, v) => (v === "oui" ? (l.creance ?? 0) > 0 : !(l.creance && l.creance > 0)),
        },
      ]}
      triInitial={{ cle: "client", sens: 1 }}
      exportCsv={{ nomFichier: "clients" }}
      icone={<Users size={28} />}
      titreVide="Aucune affaire"
      resume={(filtrees) => (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">Convenu</dt>
            <dd className="font-medium tabular-nums">
              {dtCommun(filtrees.reduce((s, l) => s + (l.caSigne ?? 0), 0))}
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">Reste dû</dt>
            <dd className="font-medium tabular-nums text-danger">
              {dtCommun(filtrees.reduce((s, l) => s + (l.creance ?? 0), 0))}
            </dd>
          </div>
        </dl>
      )}
      edition={{
        cle: ouvert?.id ?? null,
        rendu: (l) =>
          ouvert?.mode === "corriger" ? (
            <FormulaireCorrection l={l} fermer={() => setOuvert(null)} />
          ) : (
            <PanneauPieces titre={l.projet} fermer={() => setOuvert(null)}>
              <PiecesClient l={l} peutEcrire={peutEcrire} />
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
                  aria-label={`Corriger la fiche de ${l.projet}`}
                  onClick={() => setOuvert({ id: l.projetId, mode: "corriger" })}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                {l.aFiche ? (
                  <BoutonSupprimer
                    action={supprimerFicheClient}
                    champs={{ projetId: l.projetId }}
                    objet={`la fiche de facturation de ${l.projet}`}
                  />
                ) : null}
              </>
            )
          : undefined
      }
    />
  );
}

/** Pièces de paiement déposées, plus le contrat et le livrable émis. */
function PiecesClient({ l, peutEcrire }: { l: LigneClient; peutEcrire: boolean }) {
  const fichier = useRef<HTMLInputElement>(null);
  const documents = [
    l.contrat ? { ...l.contrat, libelle: "Contrat" } : null,
    l.livrable ? { ...l.livrable, libelle: "Livrable" } : null,
  ].filter((d): d is { id: string; reference: string; libelle: string } => d !== null);

  return (
    <div className="mt-2 space-y-2 border-t border-border pt-2">
      {documents.length + l.pieces.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucune pièce</p>
      ) : (
        <ul className="space-y-1">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-xs">
              <FileText size={12} className="shrink-0 text-muted-foreground" aria-hidden />
              <a
                href={`/api/documents/${d.id}/fichier`}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                {d.libelle} {d.reference}
              </a>
            </li>
          ))}
          {l.pieces.map((p) => (
            <li key={p.id} className="flex items-center gap-2 text-xs">
              <Paperclip size={12} className="shrink-0 text-muted-foreground" aria-hidden />
              <a
                href={`/api/tresorerie/registres/clients/${l.projetId}/piece/${p.id}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 truncate text-primary hover:underline"
              >
                {p.libelle || p.nom}
              </a>
              <ExternalLink size={11} className="shrink-0 text-muted-foreground" aria-hidden />
              {peutEcrire ? (
                <form
                  action={supprimerPieceClient}
                  onSubmit={(e) => {
                    confirmerAvantEnvoi(
                      e,
                      `Retirer la pièce « ${p.libelle || p.nom} » ? Elle part à la corbeille.`
                    );
                  }}
                >
                  <input type="hidden" name="projetId" value={l.projetId} />
                  <input type="hidden" name="pieceId" value={p.id} />
                  <button
                    type="submit"
                    title="Retirer cette pièce"
                    aria-label={`Retirer la pièce ${p.nom}`}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-danger"
                  >
                    <X size={12} />
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {peutEcrire ? (
        <>
          <input
            ref={fichier}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const choisi = e.target.files?.[0];
              e.target.value = "";
              if (!choisi) return;
              const donnees = new FormData();
              donnees.set("projetId", l.projetId);
              donnees.set("fichier", choisi);
              void deposerPieceClient(donnees);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => fichier.current?.click()}
          >
            <Paperclip size={13} aria-hidden /> Déposer un PDF
          </Button>
        </>
      ) : null}
    </div>
  );
}

function FormulaireCorrection({ l, fermer }: { l: LigneClient; fermer: () => void }) {
  // Refus de l'enregistrement, rendu sur la ligne : une règle métier qui dit
  // non doit se lire là où la saisie a eu lieu.
  const [refus, setRefus] = useState<string | null>(null);
  return (
    <form
      action={async (donnees) => {
        /*
         * Deux entités derrière une seule ligne : l'affaire
         * (nom, statut, montant convenu) et la fiche de
         * facturation. L'affaire passe en premier ; si elle
         * refuse, on s'arrête là et on le dit, plutôt que
         * d'enregistrer la moitié de la saisie en silence.
         */
        const r = await majAffaire(donnees);
        if (!r.ok) {
          setRefus(r.message);
          return;
        }
        setRefus(null);
        await majFicheClient(donnees);
        fermer();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="projetId" value={l.projetId} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Champ libelle="Projet">
          <Input name="nomProjet" required minLength={2} defaultValue={l.projet} className={CHAMP} />
        </Champ>
        <Champ libelle="Statut">
          <Liste name="statut" defaultValue={l.statut} className={CHAMP}>
            {STATUTS_PROJET.map((st) => (
              <option key={st} value={st}>
                {LIBELLES_STATUT_PROJET[st] ?? st}
              </option>
            ))}
          </Liste>
        </Champ>
        <Champ libelle="Montant convenu (DT)">
          <Input name="caSigne" type="number" step="0.001" min="0" defaultValue={l.caSigne ?? ""} className={`${CHAMP} text-right tabular-nums`} />
        </Champ>
        <Champ libelle="Contact" facultatif>
          <Input name="contact" defaultValue={l.contact} className={CHAMP} />
        </Champ>
        <Champ libelle="E-mail" facultatif>
          <Input name="email" type="email" defaultValue={l.email} className={CHAMP} />
        </Champ>
        <Champ libelle="Téléphone" facultatif>
          <Input name="telephone" defaultValue={l.telephone} className={CHAMP} />
        </Champ>
        {/* Adresse et matricule fiscal du client : la facture tunisienne les
            exige, et ils n'existent nulle part ailleurs dans l'application. */}
        <Champ libelle="Adresse de facturation" facultatif>
          <Input name="adresse" defaultValue={l.adresse} className={CHAMP} />
        </Champ>
        <Champ libelle="Matricule fiscal" facultatif>
          <Input name="matriculeFiscal" defaultValue={l.matriculeFiscal} className={`${CHAMP} font-mono`} />
        </Champ>
        <Champ libelle="1re tranche (DT)" facultatif>
          <Input name="tranche1" type="number" step="0.001" min="0" defaultValue={l.tranche1 ?? ""} className={`${CHAMP} text-right tabular-nums`} />
        </Champ>
        <Champ libelle="2e tranche (DT)" facultatif>
          <Input name="tranche2" type="number" step="0.001" min="0" defaultValue={l.tranche2 ?? ""} className={`${CHAMP} text-right tabular-nums`} />
        </Champ>
        <Champ libelle="Notes" facultatif className="col-span-2">
          <Input name="notes" defaultValue={l.notes} className={CHAMP} />
        </Champ>
      </div>
      <div className="flex items-center gap-2">
        {refus ? (
          <p role="alert" className="text-xs text-danger">
            {refus}
          </p>
        ) : null}
        <BoutonsCorrection fermer={fermer} />
      </div>
    </form>
  );
}
