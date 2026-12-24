"use client";

import { useState, useTransition } from "react";
import { creerFacture } from "@/modules/tresorerie/actions/tresorerie";
import {
  avertissementDepassement,
  montantProposeFacture,
  type EtatFacturationProjet,
} from "@/modules/tresorerie/services/facturation-projet";
import {
  AIDES_MOTIF_FACTURE,
  EXEMPLES_OBJET_FACTURE,
  LIBELLES_TYPE_PROJET,
  MOTIFS_FACTURE,
  type MotifFacture,
} from "@/modules/base/constantes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { nombreDT } from "@/lib/montants";
import { cn } from "@/lib/utils";

/**
 * Nouvelle facture, en un seul formulaire.
 *
 * Le **motif** d'abord : une association facture des projets, mais aussi du
 * sponsoring, des inscriptions à un événement, des formations, des
 * locations, des ventes. Pour un projet, on choisit l'affaire ouverte (son
 * reste à facturer est proposé). Pour le reste, on indique le client et
 * l'objet : l'affaire est ouverte au registre des clients du même geste.
 *
 * Le montant se saisit en HT ou en TTC, tel qu'on l'a sous les yeux. Le PDF
 * est émis avec la facture.
 */

export type ProjetAFacturer = {
  id: string;
  nom: string;
  type: string;
  clientId: string;
  etat: EtatFacturationProjet;
};

export type ClientAFacturer = { id: string; organisation: string };

const NOUVEAU = "__nouveau";
const TIMBRE = 1;

function dt(montant: number): string {
  return `${nombreDT(montant)} DT`;
}
const arrondi = (v: number) => Math.round(v * 1000) / 1000;

const champ =
  "flex h-9 w-full rounded-md border border-border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function FormulaireFacture({
  projets,
  clients,
  aujourdhui,
}: {
  projets: ProjetAFacturer[];
  clients: ClientAFacturer[];
  /** Date du jour (AAAA-MM-JJ), donnée par le serveur. */
  aujourdhui: string;
}) {
  const [motif, setMotif] = useState<MotifFacture>("PRESTATION");
  const [projetId, setProjetId] = useState("");
  const [clientId, setClientId] = useState("");
  const [nouveauClient, setNouveauClient] = useState({ organisation: "", matriculeFiscal: "", adresse: "" });
  const [objet, setObjet] = useState("");
  const [montant, setMontant] = useState("");
  const [base, setBase] = useState<"HT" | "TTC">("HT");
  const [tauxTVA, setTauxTVA] = useState("19");
  const [emission, setEmission] = useState(aujourdhui);
  const [echeance, setEcheance] = useState("");
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  // Dépassement du reste à facturer : un second clic confirme. Une facture
  // émise est numérotée et ne s'efface plus — seul un avoir la corrige.
  const [confirme, setConfirme] = useState(false);

  const projetsDuMotif = projets.filter((p) =>
    motif === "PRESTATION" ? !["SPONSORING", "FORMATION", "LOCATION", "VENTE", "AUTRE"].includes(p.type) : p.type === motif
  );
  const choisi = projetId && projetId !== NOUVEAU ? projets.find((p) => p.id === projetId) : undefined;
  // Une affaire nouvelle (ou tout motif autre que projet) : client et objet saisis.
  const saisieLibre = motif !== "PRESTATION" || projetId === NOUVEAU;
  const estNouveauClient = clientId === NOUVEAU || (saisieLibre && clients.length === 0);

  const taux = Number(tauxTVA) || 0;
  const saisi = Number(montant.replace(",", "."));
  const montantHT = Number.isFinite(saisi) && saisi > 0 ? arrondi(base === "HT" ? saisi : saisi / (1 + taux / 100)) : 0;
  const tva = arrondi(montantHT * (taux / 100));
  const depassement = choisi && montantHT > 0 ? avertissementDepassement(choisi.etat, montantHT) : null;

  // Objets déjà facturés à ce client pour ce motif (une deuxième tranche de sponsoring…).
  const objetsConnus = projets
    .filter((p) => p.type === motif && (!clientId || clientId === NOUVEAU || p.clientId === clientId))
    .map((p) => p.nom);

  function changerMotif(m: MotifFacture) {
    setMotif(m);
    setProjetId("");
    setObjet("");
    setRetour(null);
    setConfirme(false);
  }

  function changerProjet(id: string) {
    setProjetId(id);
    setRetour(null);
    setConfirme(false);
    const propose = projets.find((p) => p.id === id);
    const montantPropose = propose ? montantProposeFacture(propose.etat) : null;
    // Un projet soldé ou sans montant convenu ne propose rien : le champ se vide.
    setBase("HT");
    setMontant(montantPropose === null ? "" : String(montantPropose));
  }

  const pret =
    montantHT > 0 &&
    Boolean(emission) &&
    (saisieLibre
      ? objet.trim().length >= 2 && (estNouveauClient ? nouveauClient.organisation.trim().length >= 2 : Boolean(clientId))
      : Boolean(choisi));

  function envoyer() {
    if (depassement && !confirme) {
      setConfirme(true);
      return;
    }
    setConfirme(false);
    setRetour(null);
    demarrer(async () => {
      const d = new FormData();
      if (saisieLibre) {
        d.set("motif", motif);
        d.set("objet", objet.trim());
        if (estNouveauClient) {
          d.set("organisation", nouveauClient.organisation.trim());
          d.set("matriculeFiscal", nouveauClient.matriculeFiscal.trim());
          d.set("adresse", nouveauClient.adresse.trim());
        } else d.set("clientId", clientId);
      } else d.set("projetId", projetId);
      d.set("montantHT", String(montantHT));
      d.set("tauxTVA", tauxTVA);
      d.set("emission", emission);
      if (echeance) d.set("echeance", echeance);
      try {
        const r = await creerFacture(d);
        setRetour(r);
        if (r.ok) {
          setProjetId("");
          setObjet("");
          setMontant("");
          setEcheance("");
          setNouveauClient({ organisation: "", matriculeFiscal: "", adresse: "" });
          if (clientId === NOUVEAU) setClientId("");
        }
      } catch (err) {
        setRetour({ ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* Motif */}
      <div>
        <p className="mb-1.5 text-sm font-medium">Motif</p>
        <div role="radiogroup" aria-label="Motif de la facture" className="flex flex-wrap gap-1.5">
          {MOTIFS_FACTURE.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={motif === m}
              onClick={() => changerMotif(m)}
              className={cn(
                "h-8 rounded-md border px-2.5 text-[13px] transition-colors",
                motif === m
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {LIBELLES_TYPE_PROJET[m]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">{AIDES_MOTIF_FACTURE[motif]}</p>
      </div>

      {/* Projet, ou client et objet */}
      {motif === "PRESTATION" ? (
        <label className="block text-sm">
          Projet
          <select
            value={projetId}
            onChange={(e) => changerProjet(e.target.value)}
            className={cn(champ, "mt-1")}
          >
            <option value="">Choisir un projet</option>
            {projetsDuMotif.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
                {p.etat.resteAFacturer !== null ? ` — reste ${dt(p.etat.resteAFacturer)}` : ""}
              </option>
            ))}
            <option value={NOUVEAU}>Nouveau projet…</option>
          </select>
        </label>
      ) : null}

      {choisi ? (
        <p className="rounded-md bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
          {choisi.etat.caSigne === null ? (
            <>Pas de montant convenu. Déjà facturé : {dt(choisi.etat.netFacture)} HT.</>
          ) : (
            <>
              Convenu {dt(choisi.etat.caSigne)} · facturé {dt(choisi.etat.netFacture)}
              {choisi.etat.credite > 0 ? ` (dont ${dt(choisi.etat.credite)} crédités)` : ""} ·{" "}
              {choisi.etat.solde ? (
                <span className="font-medium text-warning">entièrement facturé</span>
              ) : choisi.etat.depassement > 0 ? (
                <span className="font-medium text-warning">dépassé de {dt(choisi.etat.depassement)}</span>
              ) : (
                <span className="font-medium text-foreground">reste {dt(choisi.etat.resteAFacturer ?? 0)} HT</span>
              )}
            </>
          )}
        </p>
      ) : null}

      {saisieLibre ? (
        <div className="space-y-3">
          {clients.length > 0 ? (
            <label className="block text-sm">
              {motif === "SPONSORING" ? "Sponsor" : "Client"}
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={cn(champ, "mt-1")}>
                <option value="">Choisir</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.organisation}
                  </option>
                ))}
                <option value={NOUVEAU}>Nouveau…</option>
              </select>
            </label>
          ) : null}
          {estNouveauClient ? (
            <div className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
              <Input
                value={nouveauClient.organisation}
                onChange={(e) => setNouveauClient({ ...nouveauClient, organisation: e.target.value })}
                placeholder="Raison sociale *"
                aria-label="Raison sociale du nouveau client"
                className="sm:col-span-2"
              />
              <Input
                value={nouveauClient.matriculeFiscal}
                onChange={(e) => setNouveauClient({ ...nouveauClient, matriculeFiscal: e.target.value })}
                placeholder="Matricule fiscal"
                aria-label="Matricule fiscal du nouveau client"
              />
              <Input
                value={nouveauClient.adresse}
                onChange={(e) => setNouveauClient({ ...nouveauClient, adresse: e.target.value })}
                placeholder="Adresse"
                aria-label="Adresse du nouveau client"
              />
            </div>
          ) : null}
          <label className="block text-sm">
            {motif === "PRESTATION" ? "Nom du projet" : "Objet"}
            <Input
              value={objet}
              onChange={(e) => setObjet(e.target.value)}
              placeholder={EXEMPLES_OBJET_FACTURE[motif]}
              list="objets-connus"
              className="mt-1"
            />
            <datalist id="objets-connus">
              {[...new Set(objetsConnus)].map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </label>
        </div>
      ) : null}

      {/* Montant */}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label className="block text-sm">
          Montant
          <div className="mt-1 flex">
            <Input
              type="number"
              min={0.01}
              step="0.001"
              value={montant}
              onChange={(e) => {
                setMontant(e.target.value);
                setConfirme(false);
              }}
              // Le montant proposé (reste à facturer) se remplace en tapant.
              onFocus={(e) => e.currentTarget.select()}
              placeholder={`Montant ${base}`}
              aria-label={`Montant ${base} de la facture`}
              className="rounded-r-none"
            />
            <div role="group" aria-label="Montant saisi en" className="flex overflow-hidden rounded-r-md border border-l-0 border-border text-xs">
              {(["HT", "TTC"] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={base === b}
                  onClick={() => {
                    if (montantHT > 0) setMontant(String(b === "HT" ? montantHT : arrondi(montantHT + tva)));
                    setBase(b);
                  }}
                  className={cn(
                    "px-2.5 transition-colors",
                    base === b ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"
                  )}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </label>
        <label className="block w-20 text-sm">
          TVA %
          <Input type="number" min={0} max={100} value={tauxTVA} onChange={(e) => setTauxTVA(e.target.value)} className="mt-1" />
        </label>
      </div>
      {montantHT > 0 ? (
        <p className="text-xs tabular-nums text-muted-foreground">
          HT {dt(montantHT)} · TVA {dt(tva)} · timbre {dt(TIMBRE)} ·{" "}
          <span className="font-medium text-foreground">net à payer {dt(arrondi(montantHT + tva + TIMBRE))}</span>
        </p>
      ) : null}

      {depassement ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/5 px-2 py-1.5 text-xs text-warning">
          {depassement}
        </p>
      ) : null}

      {/* Dates */}
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          Date
          <Input type="date" value={emission} onChange={(e) => setEmission(e.target.value)} className="mt-1" />
        </label>
        <label className="block text-sm" title="Date limite de paiement : 30 jours après la facture si vous ne la précisez pas. Elle sert au suivi des retards, elle n'est pas imprimée.">
          Payable avant <span className="text-muted-foreground">(30 j)</span>
          <Input type="date" value={echeance} min={emission} onChange={(e) => setEcheance(e.target.value)} className="mt-1" />
        </label>
      </div>

      <Button type="button" className="w-full" disabled={enCours || !pret} onClick={envoyer}>
        {enCours
          ? "Émission…"
          : depassement && confirme
            ? "Confirmer : émettre malgré le dépassement"
            : depassement
              ? "Émettre quand même…"
              : "Émettre la facture"}
      </Button>

      {retour ? (
        <p
          role="status"
          className={`whitespace-pre-line rounded-md px-2 py-1.5 text-xs ${
            retour.ok ? "bg-success/10 text-success" : "border border-danger/40 bg-danger/5 text-danger"
          }`}
        >
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}
