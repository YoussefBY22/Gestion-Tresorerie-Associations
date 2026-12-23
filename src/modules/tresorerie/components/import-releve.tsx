"use client";

import { useState } from "react";
import { Check, FileUp } from "lucide-react";
import { saisirFlux } from "@/modules/tresorerie/actions/tresorerie";
import {
  lireReleveCsv,
  rapprocher,
  type LigneReleve,
  type OperationBanque,
} from "@/modules/tresorerie/services/rapprochement";
import { lireReleveMisEnPage } from "@/modules/tresorerie/services/releve-mise-en-page";
import { Button } from "@/components/ui/button";
import { dt } from "@/lib/montants";

/**
 * Rapprochement bancaire : on dépose le relevé exporté par la banque (CSV),
 * il est lu dans le navigateur et rapproché des opérations du compte banque.
 * Les lignes sans opération s'ajoutent en un clic (catégorie à choisir) ;
 * les opérations absentes du relevé sont signalées (pas encore passées, ou
 * erreur de saisie).
 */
export function ImportReleve({
  operations,
  categories,
}: {
  operations: OperationBanque[];
  categories: string[];
}) {
  const [resultat, setResultat] = useState<ReturnType<typeof rapprocher> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ajoutees, setAjoutees] = useState<Set<number>>(new Set());
  const [choix, setChoix] = useState<Record<number, string>>({});
  const [etape, setEtape] = useState<string | null>(null);
  /** Contrôle des soldes du relevé : écart en DT, null si non vérifiable. */
  const [controle, setControle] = useState<number | null>(null);

  /** CSV, PDF (texte ou scanné) ou photo : tout est lu sur l'appareil. */
  async function lireFichier(fichier: File): Promise<{ lignes: LigneReleve[]; ecart: number | null }> {
    const nom = fichier.name.toLowerCase();
    if (fichier.type === "text/csv" || nom.endsWith(".csv") || nom.endsWith(".txt")) {
      return { lignes: lireReleveCsv(await fichier.text()), ecart: null };
    }
    const { motsDuPdf, motsParOcr } = await import("@/modules/tresorerie/services/extraction-releve");
    const pages =
      fichier.type === "application/pdf" || nom.endsWith(".pdf")
        ? await motsDuPdf(await fichier.arrayBuffer(), setEtape)
        : [await motsParOcr(fichier, setEtape)];
    const lu = lireReleveMisEnPage(pages);
    if (!lu.enTete) {
      throw new Error("Colonnes Débit et Crédit introuvables : la photo doit montrer l'en-tête du tableau, bien à plat.");
    }
    return { lignes: lu.lignes, ecart: lu.ecart };
  }

  async function lire(fichier: File) {
    setErreur(null);
    setAjoutees(new Set());
    setResultat(null);
    setControle(null);
    setEtape("Lecture du relevé");
    try {
      const { lignes: releve, ecart } = await lireFichier(fichier);
      setControle(ecart);
      if (releve.length === 0) {
        setErreur("Aucune opération lisible dans ce relevé.");
        return;
      }
      setResultat(rapprocher(releve, operations));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
    } finally {
      setEtape(null);
    }
  }

  async function ajouter(ligne: LigneReleve, i: number) {
    const categorie = choix[i] ?? categories[0];
    const donnees = new FormData();
    donnees.set("type", ligne.montant > 0 ? "ENCAISSEMENT" : "DECAISSEMENT");
    donnees.set("montant", String(Math.abs(ligne.montant)));
    donnees.set("date", ligne.date);
    donnees.set("tiers", ligne.libelle.slice(0, 120) || "Opération bancaire");
    donnees.set("categorie", categorie);
    donnees.set("modePaiement", "VIREMENT");
    donnees.set("compte", "BANQUE");
    donnees.set("justificatifRef", `Relevé du ${ligne.date}`);
    try {
      await saisirFlux(donnees);
      setAjoutees((s) => new Set(s).add(i));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground hover:bg-muted/50">
        <FileUp size={22} aria-hidden />
        <span className="font-medium text-foreground">Choisir le relevé</span>
        <span className="text-xs">PDF, photo ou CSV — lu sur l&apos;appareil</span>
        <input
          type="file"
          accept=".pdf,application/pdf,image/*,.csv,text/csv,text/plain"
          disabled={etape !== null}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void lire(f);
          }}
        />
      </label>

      {etape ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-3 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" aria-hidden />
          {etape}…
        </p>
      ) : null}

      {erreur ? (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">
          {erreur}
        </p>
      ) : null}

      {resultat && controle !== null ? (
        <p
          role="status"
          className={`rounded-md border px-3 py-2 text-xs ${
            Math.abs(controle) < 0.0005 ? "border-success/40 bg-success/5 text-success" : "border-warning/40 bg-warning/5 text-warning"
          }`}
        >
          {Math.abs(controle) < 0.0005
            ? "Soldes vérifiés : solde initial + opérations = solde final du relevé."
            : `Écart de ${dt(Math.abs(controle))} avec le solde final du relevé : un montant a pu être mal lu, vérifiez les lignes.`}
        </p>
      ) : null}

      {resultat ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Rapprochées", resultat.rapproches.length, "text-success"],
              ["À saisir", resultat.aSaisir.length - ajoutees.size, "text-warning"],
              ["Absentes du relevé", resultat.absentesDuReleve.length, "text-muted-foreground"],
            ].map(([l, n, c]) => (
              <div key={String(l)} className="rounded-lg border border-border p-2">
                <dd className={`text-xl font-semibold tabular-nums ${c}`}>{n}</dd>
                <dt className="text-[11px] text-muted-foreground">{l}</dt>
              </div>
            ))}
          </dl>

          {resultat.aSaisir.length ? (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Sur le relevé, pas dans l&apos;application</h3>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {resultat.aSaisir.map((l, i) => (
                  <li key={i} className="space-y-2 p-2.5 text-sm">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs tabular-nums text-muted-foreground">{l.date}</span>
                      <span className="min-w-0 flex-1 truncate" title={l.libelle}>
                        {l.libelle}
                      </span>
                      {l.incertain ? (
                        <span
                          className="whitespace-nowrap rounded bg-warning/10 px-1.5 text-[11px] text-warning"
                          title="Un chiffre de ce montant était peu lisible sur la photo : comparez avec le relevé."
                        >
                          à vérifier
                        </span>
                      ) : null}
                      <span className={`whitespace-nowrap font-medium tabular-nums ${l.montant > 0 ? "text-success" : "text-danger"}`}>
                        {l.montant > 0 ? "+" : "\u2212"}
                        {dt(Math.abs(l.montant))}
                      </span>
                    </div>
                    {ajoutees.has(i) ? (
                      <p className="flex items-center gap-1 text-xs text-success">
                        <Check size={12} aria-hidden /> Ajoutée aux opérations
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <select
                          aria-label="Catégorie"
                          value={choix[i] ?? categories[0]}
                          onChange={(e) => setChoix((c) => ({ ...c, [i]: e.target.value }))}
                          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-xs"
                        >
                          {categories.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => void ajouter(l, i)}>
                          Ajouter
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {resultat.absentesDuReleve.length ? (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Dans l&apos;application, pas sur le relevé</h3>
              <ul className="divide-y divide-border rounded-lg border border-border text-sm">
                {resultat.absentesDuReleve.map((o) => (
                  <li key={o.id} className="flex items-baseline gap-2 p-2.5">
                    <span className="text-xs tabular-nums text-muted-foreground">{o.date}</span>
                    <span className="min-w-0 flex-1 truncate">{o.tiers}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {o.entree ? "+" : "\u2212"}
                      {dt(o.montant)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Pas encore passées par la banque, ou à vérifier.</p>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
