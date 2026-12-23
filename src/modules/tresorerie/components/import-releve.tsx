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

  async function lire(fichier: File) {
    setErreur(null);
    setAjoutees(new Set());
    const texte = await fichier.text();
    const releve = lireReleveCsv(texte);
    if (releve.length === 0) {
      setResultat(null);
      setErreur("Aucune opération lisible : vérifiez qu'il s'agit bien du relevé exporté en CSV.");
      return;
    }
    setResultat(rapprocher(releve, operations));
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
        <span className="font-medium text-foreground">Choisir le relevé (CSV)</span>
        <span className="text-xs">Exporté depuis l&apos;espace en ligne de la banque</span>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void lire(f);
          }}
        />
      </label>

      {erreur ? (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger">
          {erreur}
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
