"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Repeat, X } from "lucide-react";
import { saisirFlux } from "@/modules/tresorerie/actions/tresorerie";
import type { Proposition } from "@/modules/tresorerie/services/recurrentes";
import { dt } from "@/lib/montants";

/**
 * Opérations qui reviennent chaque mois (loyer, assurance, abonnement) :
 * proposées en tête des opérations, ajoutées en un clic ou écartées pour
 * le mois. Une confirmation au lieu d'une saisie.
 */
export function OperationsRecurrentes({ propositions, mois }: { propositions: Proposition[]; mois: string }) {
  const cle = `tresorerie.recurrentes-ecartees.${mois}`;
  const ecarteesBrut = useSyncExternalStore(
    (r) => {
      window.addEventListener("storage", r);
      return () => window.removeEventListener("storage", r);
    },
    () => localStorage.getItem(cle) ?? "[]",
    () => "[]"
  );
  const [local, setLocal] = useState<string[]>([]);
  const [faites, setFaites] = useState<string[]>([]);
  const ecartees = [...(JSON.parse(ecarteesBrut) as string[]), ...local];
  const visibles = propositions.filter((p) => !ecartees.includes(p.cle));
  if (visibles.length === 0) return null;

  function ecarter(p: Proposition) {
    const suivantes = [...ecartees, p.cle];
    localStorage.setItem(cle, JSON.stringify(suivantes));
    setLocal(suivantes);
  }

  async function ajouter(p: Proposition) {
    const donnees = new FormData();
    donnees.set("type", p.type);
    donnees.set("montant", String(p.montant));
    donnees.set("date", p.date);
    donnees.set("tiers", p.tiers);
    donnees.set("categorie", p.categorie);
    donnees.set("modePaiement", p.modePaiement ?? "VIREMENT");
    if (p.compte) donnees.set("compte", p.compte);
    await saisirFlux(donnees);
    setFaites((f) => [...f, p.cle]);
  }

  return (
    <section className="mb-4 rounded-xl border border-border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Repeat size={15} className="text-muted-foreground" aria-hidden />
        À confirmer ce mois-ci
        <span className="font-normal text-muted-foreground">{visibles.length}</span>
      </h2>
      <ul className="divide-y divide-border">
        {visibles.map((p) => (
          <li key={p.cle} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{p.tiers}</span>
              <span className="text-muted-foreground"> · {p.categorie}</span>
            </span>
            <span className={`whitespace-nowrap tabular-nums ${p.type === "ENCAISSEMENT" ? "text-success" : ""}`}>
              {p.type === "ENCAISSEMENT" ? "+" : "\u2212"}
              {dt(p.montant)}
            </span>
            {faites.includes(p.cle) ? (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <Check size={13} aria-hidden /> Ajoutée
              </span>
            ) : (
              <span className="flex gap-1">
                <button
                  type="button"
                  onClick={() => void ajouter(p)}
                  className="h-7 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted"
                >
                  Ajouter le {Number(p.date.slice(8, 10))}
                </button>
                <button
                  type="button"
                  onClick={() => ecarter(p)}
                  aria-label={`Écarter ${p.tiers} pour ce mois`}
                  title="Pas ce mois-ci"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                >
                  <X size={14} />
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
