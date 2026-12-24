"use client";

import { useState } from "react";
import { FileDown, FileMinus2, FileText, Mail, MessageCircle, Pencil, Receipt } from "lucide-react";
import { BoutonPartager } from "@/components/ui/bouton-partager";
import {
  encaisserFacture,
  modifierFacture,
  supprimerFacture,
} from "@/modules/tresorerie/actions/tresorerie";
import { emettreFacturePdf } from "@/modules/tresorerie/actions/recus";
import { LIBELLES_MODE_PAIEMENT } from "@/modules/tresorerie/services/caisse";
import {
  AvoirsFacture,
  type FacturePourAvoir,
} from "@/modules/tresorerie/components/avoirs-facture";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { DataTable, type ColonneTable, type FiltreTable } from "@/components/ui/data-table";
import { dt } from "@/lib/montants";

/**
 * Factures — la liste, et tout ce qu'on fait d'une facture, sur sa ligne.
 *
 * Encaisser, corriger, créditer par un avoir : ces trois gestes vivaient
 * dans trois zones différentes de la page — un formulaire par facture
 * impayée sous le tableau, puis toutes les factures relistées pour les
 * avoirs. On cherchait sa facture deux fois. Ils s'ouvrent désormais sur la
 * ligne de la facture concernée.
 */

export type FactureLigne = {
  id: string;
  numero: string;
  client: string;
  projet: string;
  /** Motif de la facture : Projet, Sponsoring, Location… */
  motif: string;
  montantHT: number;
  tauxTVA: number;
  timbreFiscal: number;
  ttc: number;
  emission: string;
  emissionISO: string;
  echeance: string;
  echeanceISO: string;
  statut: string;
  enRetard: boolean;
  /** Identifiant du PDF émis, s'il existe — le rend consultable. */
  documentId: string | null;
  /** E-mail du client (fiche client), destinataire proposé au partage. */
  emailClient?: string | null;
  /** Liens de relance (e-mail, WhatsApp) pré-rédigés, si la fiche client les permet. */
  relance?: { email: string | null; whatsapp: string | null } | null;
};

type Mode = "corriger" | "encaisser" | "avoir";

const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

const CHAMP =
  "h-8 rounded-md border border-border bg-card px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function aujourdhuiISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const ICONE =
  "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

function BoutonsFormulaire({ fermer, libelle }: { fermer: () => void; libelle: string }) {
  return (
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
        {libelle}
      </button>
    </div>
  );
}

export function TableFactures({
  factures,
  avoirs,
  modesPaiement,
  peutEcrire,
  recherche,
  filtresInitiaux,
}: {
  factures: FactureLigne[];
  /** Avoirs et reste créditable, par identifiant de facture. */
  avoirs: Record<string, FacturePourAvoir>;
  modesPaiement: readonly string[];
  peutEcrire: boolean;
  recherche?: string;
  filtresInitiaux?: Record<string, string>;
}) {
  const [ouverte, setOuverte] = useState<{ cle: string; mode: Mode } | null>(null);
  const fermer = () => setOuverte(null);

  const colonnes: ColonneTable<FactureLigne>[] = [
    {
      cle: "numero",
      libelle: "N°",
      valeurTri: (f) => f.numero,
      valeurCsv: (f) => f.numero,
      rendu: (f) => (
        <span className="font-medium tabular-nums" title={`Émise le ${f.emission}`}>
          {f.numero}
        </span>
      ),
      className: "w-32",
    },
    {
      cle: "client",
      libelle: "Client",
      valeurTri: (f) => f.client.toLowerCase(),
      valeurCsv: (f) => f.client,
      rendu: (f) => <span title={f.client}>{f.client}</span>,
    },
    {
      cle: "projet",
      libelle: "Objet",
      valeurTri: (f) => f.projet.toLowerCase(),
      valeurCsv: (f) => `${f.motif} — ${f.projet}`,
      rendu: (f) => (
        <span className="text-muted-foreground" title={`${f.motif} — ${f.projet}`}>
          {f.motif !== "Projet" ? <span className="mr-1.5 text-foreground">{f.motif}</span> : null}
          {f.projet}
        </span>
      ),
    },
    {
      cle: "ttc",
      libelle: "Montant TTC",
      alignement: "droite",
      valeurTri: (f) => f.ttc,
      valeurCsv: (f) => f.ttc,
      rendu: (f) => (
        <span className="font-medium" title={`${dt(f.montantHT)} HT · TVA ${f.tauxTVA} %`}>
          {dt(f.ttc)}
        </span>
      ),
      className: "w-36",
    },
    {
      cle: "emission",
      libelle: "Émise le",
      exportSeulement: true,
      valeurCsv: (f) => f.emission,
      rendu: () => null,
    },
    {
      cle: "echeance",
      libelle: "Échéance",
      valeurTri: (f) => f.echeanceISO,
      valeurCsv: (f) => f.echeance,
      rendu: (f) => (
        <span className={f.enRetard ? "text-danger tabular-nums" : "text-muted-foreground tabular-nums"}>
          {DATE_COURTE.format(new Date(f.echeanceISO))}
        </span>
      ),
      className: "w-32",
    },
    {
      cle: "statut",
      libelle: "Statut",
      valeurTri: (f) => (f.statut === "PAYEE" ? 2 : f.statut === "ANNULEE" ? 3 : f.enRetard ? 0 : 1),
      valeurCsv: (f) =>
        f.statut === "PAYEE" ? "Payée" : f.statut === "ANNULEE" ? "Annulée par avoir" : f.enRetard ? "Paiement en retard" : "À encaisser",
      // Une facture émise est l'état normal : il ne s'affiche pas en couleur
      // d'alerte. Seul le retard en porte une.
      rendu: (f) =>
        f.statut === "PAYEE" ? (
          <Badge variant="success">Payée</Badge>
        ) : f.statut === "ANNULEE" ? (
          <Badge variant="muted">Annulée par avoir</Badge>
        ) : f.enRetard ? (
          <Badge variant="danger" title="Échéance dépassée : le client n'a pas encore payé">Paiement en retard</Badge>
        ) : (
          <Badge variant="muted">À encaisser</Badge>
        ),
      className: "w-32",
    },
  ];

  const filtres: FiltreTable<FactureLigne>[] = [
    {
      cle: "statut",
      libelle: "Statut",
      options: [
        { valeur: "EMISE", libelle: "À encaisser" },
        { valeur: "RETARD", libelle: "Paiement en retard" },
        { valeur: "PAYEE", libelle: "Payée" },
      ],
      predicat: (f, v) => (v === "RETARD" ? f.enRetard : f.statut === v),
    },
    {
      cle: "motif",
      libelle: "Motif",
      options: [...new Set(factures.map((f) => f.motif))]
        .sort((a, b) => a.localeCompare(b, "fr"))
        .map((m) => ({ valeur: m, libelle: m })),
      predicat: (f, v) => f.motif === v,
    },
    {
      cle: "client",
      libelle: "Client",
      options: [...new Set(factures.map((f) => f.client))]
        .sort((a, b) => a.localeCompare(b, "fr"))
        .map((c) => ({ valeur: c, libelle: c })),
      predicat: (f, v) => f.client === v,
    },
  ];

  function rendreFormulaire(f: FactureLigne) {
    if (!ouverte) return null;

    if (ouverte.mode === "encaisser") {
      return (
        <form
          action={async (donnees) => {
            await encaisserFacture(f.id, donnees);
            fermer();
          }}
          onKeyDown={(e) => e.key === "Escape" && fermer()}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="mr-2 text-sm">
            Encaisser <span className="font-medium">{f.numero}</span>
            <span className="ml-1.5 text-muted-foreground tabular-nums">{dt(f.ttc)}</span>
          </span>
          <Input name="date" type="date" defaultValue={aujourdhuiISO()} aria-label="Date d'encaissement" className="h-8 w-36 text-xs" />
          <select name="modePaiement" defaultValue="VIREMENT" aria-label="Mode de paiement" className={CHAMP}>
            {modesPaiement.map((m) => (
              <option key={m} value={m}>
                {LIBELLES_MODE_PAIEMENT[m] ?? m}
              </option>
            ))}
          </select>
          <Input name="justificatifRef" placeholder="Pièce (facultatif)" aria-label="Pièce justificative" className="h-8 w-44 text-xs" />
          <BoutonsFormulaire fermer={fermer} libelle="Encaisser" />
        </form>
      );
    }

    if (ouverte.mode === "avoir") {
      const a = avoirs[f.id];
      return (
        <div className="space-y-2" onKeyDown={(e) => e.key === "Escape" && fermer()}>
          {a ? <AvoirsFacture facture={a} peutEcrire={peutEcrire} /> : null}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={fermer}
              className="h-8 rounded-md px-3 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Fermer
            </button>
          </div>
        </div>
      );
    }

    return (
      <form
        action={async (donnees) => {
          await modifierFacture(donnees);
          fermer();
        }}
        onKeyDown={(e) => e.key === "Escape" && fermer()}
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="factureId" value={f.id} />
        <span className="mr-2 text-sm font-medium">{f.numero}</span>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          HT
          <Input name="montantHT" type="number" step="0.001" min="0.001" defaultValue={f.montantHT} required className="h-8 w-28 text-right text-xs tabular-nums" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          TVA %
          <Input name="tauxTVA" type="number" min="0" max="100" defaultValue={f.tauxTVA} className="h-8 w-16 text-right text-xs" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Timbre
          <Input name="timbreFiscal" type="number" step="0.001" min="0" defaultValue={f.timbreFiscal} className="h-8 w-20 text-right text-xs" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Échéance
          <Input name="echeance" type="date" defaultValue={f.echeanceISO.slice(0, 10)} required className="h-8 w-36 text-xs" />
        </label>
        <BoutonsFormulaire fermer={fermer} libelle="Enregistrer" />
      </form>
    );
  }

  return (
    <DataTable
      rechercheInitiale={recherche}
      filtresInitiaux={filtresInitiaux}
      lienLigne={(f) => (f.documentId ? `/documents/${f.documentId}` : undefined)}
      lignes={factures}
      cleLigne={(f) => f.id}
      colonnes={colonnes}
      rechercheTexte={(f) => `${f.numero} ${f.client} ${f.projet} ${f.motif}`}
      placeholderRecherche="Rechercher un numéro, un client"
      filtres={filtres}
      cleMemoire="factures"
      exportCsv={{ nomFichier: "factures.csv" }}
      titreVide="Aucune facture"
      descriptionVide="Les factures émises sur l'exercice s'afficheront ici."
      icone={<Receipt size={28} />}
      edition={ouverte ? { cle: ouverte.cle, rendu: rendreFormulaire } : undefined}
      actionsLigne={(f) => {
        // Payée, ou entièrement annulée par avoir : rien à encaisser ni à corriger.
        const reglee = f.statut === "PAYEE" || f.statut === "ANNULEE";
        return (
          <>
            {peutEcrire && !reglee ? (
              <button
                type="button"
                onClick={() => setOuverte({ cle: f.id, mode: "encaisser" })}
                className="mr-1 h-7 rounded-md border border-border bg-card px-2.5 text-xs font-medium transition-colors hover:bg-muted"
              >
                Encaisser
              </button>
            ) : null}
            {/* Relance en un clic : e-mail ou WhatsApp pré-rédigés (liens
                locaux, aucun service d'envoi). */}
            {f.relance?.email ? (
              <a
                href={f.relance.email}
                title="Relancer par e-mail"
                aria-label={`Relancer ${f.client} par e-mail`}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Mail size={14} />
              </a>
            ) : null}
            {f.relance?.whatsapp ? (
              <a
                href={f.relance.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                title="Relancer par WhatsApp"
                aria-label={`Relancer ${f.client} par WhatsApp`}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-success"
              >
                <MessageCircle size={14} />
              </a>
            ) : null}
            {f.documentId ? (
              <a
                href={`/api/documents/${f.documentId}/fichier`}
                target="_blank"
                rel="noopener noreferrer"
                title="Ouvrir le PDF"
                aria-label={`Ouvrir le PDF de la facture ${f.numero}`}
                className={ICONE}
              >
                <FileText size={14} />
              </a>
            ) : null}
            {f.documentId ? (
              <BoutonPartager
                url={`/api/documents/${f.documentId}/fichier`}
                nomFichier={`Facture ${f.numero.replace(/[^\w.-]+/g, "-")}.pdf`}
                sujet={`Facture ${f.numero}`}
                texte={`Bonjour,\n\nVeuillez trouver ci-joint la facture ${f.numero}, d'un montant de ${dt(f.ttc)}.\n\nCordialement,`}
                destinataire={f.emailClient}
                libelle={`Envoyer la facture ${f.numero}`}
                className={ICONE}
              />
            ) : peutEcrire ? (
              <form action={emettreFacturePdf}>
                <input type="hidden" name="factureId" value={f.id} />
                <button type="submit" title="Produire le PDF" aria-label={`Produire le PDF de la facture ${f.numero}`} className={ICONE}>
                  <FileDown size={14} />
                </button>
              </form>
            ) : null}
            {peutEcrire ? (
              <button
                type="button"
                title="Avoir"
                aria-label={`Avoirs de la facture ${f.numero}`}
                onClick={() => setOuverte({ cle: f.id, mode: "avoir" })}
                className={ICONE}
              >
                <FileMinus2 size={14} />
              </button>
            ) : null}
            {peutEcrire && !reglee ? (
              <>
                <button
                  type="button"
                  title="Corriger"
                  aria-label={`Corriger la facture ${f.numero}`}
                  onClick={() => setOuverte({ cle: f.id, mode: "corriger" })}
                  className={ICONE}
                >
                  <Pencil size={14} />
                </button>
                <BoutonSupprimer
                  action={supprimerFacture}
                  champs={{ factureId: f.id }}
                  objet={`la facture ${f.numero}`}
                  consequence="Part à la corbeille, restaurable 30 jours. Son numéro reste consommé."
                />
              </>
            ) : null}
          </>
        );
      }}
    />
  );
}
