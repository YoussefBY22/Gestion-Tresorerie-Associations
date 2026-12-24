"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Filtres de la vue d'ensemble : un autre exercice, ou une période.
 *
 * Ils ne changent **que cette page** : le reste de l'application reste sur
 * l'exercice actif. On regarde l'exercice précédent sans rien rouvrir.
 */

export type ExerciceChoix = { id: string; annee: string; actif: boolean };

type Periode = "exercice" | "mois" | "moisDernier" | "trimestre" | "perso";

const champ =
  "h-8 rounded-md border border-border bg-card px-2 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function bornesDe(p: Periode, aujourdhui: Date): { du: string; au: string } | null {
  const a = aujourdhui.getFullYear();
  const m = aujourdhui.getMonth();
  if (p === "mois") return { du: iso(new Date(a, m, 1)), au: iso(new Date(a, m + 1, 0)) };
  if (p === "moisDernier") return { du: iso(new Date(a, m - 1, 1)), au: iso(new Date(a, m, 0)) };
  if (p === "trimestre") {
    const debut = Math.floor(m / 3) * 3;
    return { du: iso(new Date(a, debut, 1)), au: iso(new Date(a, debut + 3, 0)) };
  }
  return null;
}

export function FiltresVueEnsemble({
  exercices,
  exercice,
  du,
  au,
  aujourdhui,
}: {
  exercices: ExerciceChoix[];
  /** Exercice affiché. */
  exercice: string;
  du?: string;
  au?: string;
  /** Date du jour (AAAA-MM-JJ), donnée par le serveur. */
  aujourdhui: string;
}) {
  const router = useRouter();
  const jour = new Date(`${aujourdhui}T12:00:00`);
  const reconnue = (["mois", "moisDernier", "trimestre"] as const).find((p) => {
    const b = bornesDe(p, jour);
    return b && b.du === du && b.au === au;
  });
  const [periode, setPeriode] = useState<Periode>(!du && !au ? "exercice" : (reconnue ?? "perso"));
  const [debut, setDebut] = useState(du ?? "");
  const [fin, setFin] = useState(au ?? "");

  function aller(e: string, d?: string, f?: string) {
    const p = new URLSearchParams();
    const actif = exercices.find((x) => x.actif)?.id;
    if (e && e !== actif) p.set("exercice", e);
    if (d) p.set("du", d);
    if (f) p.set("au", f);
    router.push(p.size ? `/?${p}` : "/");
  }

  function changerPeriode(p: Periode) {
    setPeriode(p);
    if (p === "perso") return;
    const b = bornesDe(p, jour);
    aller(exercice, b?.du, b?.au);
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Filtres de la vue d'ensemble">
      {exercices.length > 1 ? (
        <select value={exercice} onChange={(e) => aller(e.target.value)} aria-label="Exercice affiché" className={champ}>
          {exercices.map((x) => (
            <option key={x.id} value={x.id}>
              {x.annee}
              {x.actif ? " (en cours)" : ""}
            </option>
          ))}
        </select>
      ) : null}
      <select value={periode} onChange={(e) => changerPeriode(e.target.value as Periode)} aria-label="Période" className={champ}>
        <option value="exercice">Tout l&apos;exercice</option>
        <option value="mois">Ce mois</option>
        <option value="moisDernier">Mois dernier</option>
        <option value="trimestre">Ce trimestre</option>
        <option value="perso">Période…</option>
      </select>
      {periode === "perso" ? (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            aller(exercice, debut || undefined, fin || undefined);
          }}
        >
          <input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} aria-label="Du" className={champ} />
          <span className="text-xs text-muted-foreground">au</span>
          <input type="date" value={fin} min={debut || undefined} onChange={(e) => setFin(e.target.value)} aria-label="Au" className={champ} />
          <button type="submit" className={cn(champ, "bg-primary px-3 text-primary-foreground hover:bg-primary-hover")}>
            Voir
          </button>
        </form>
      ) : null}
    </div>
  );
}
