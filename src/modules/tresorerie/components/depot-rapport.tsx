"use client";

import { useState, useTransition } from "react";
import { deposerRapport } from "@/modules/tresorerie/actions/rapports";
import { Button } from "@/components/ui/button";

/** Dépôt d'un rapport déjà rédigé (PDF ou Word) pour une période. */
export function DepotRapport({ mois }: { mois: { valeur: string; libelle: string }[] }) {
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const dernier = mois.at(-1)?.valeur;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const donnees = new FormData(form);
        demarrer(async () => {
          try {
            const r = await deposerRapport(donnees);
            setRetour(r);
            if (r.ok) form.reset();
          } catch (err) {
            setRetour({ ok: false, message: err instanceof Error ? err.message : String(err) });
          }
        });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        {(["mois", "moisFin"] as const).map((nom) => (
          <label key={nom} className="text-sm">
            {nom === "mois" ? "Du mois" : "Au mois"}
            <select name={nom} defaultValue={dernier} className="mt-1 h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
              {mois.map((m) => (
                <option key={m.valeur} value={m.valeur}>{m.libelle}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label className="block text-sm">
        Titre
        <input name="titre" required minLength={3} maxLength={120} placeholder="Rapport moral et financier du semestre" className="mt-1 h-9 w-full rounded-md border border-border bg-card px-3 text-sm" />
      </label>
      <input
        name="fichier"
        type="file"
        required
        accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-sm"
      />
      <Button type="submit" variant="outline" className="w-full" disabled={enCours}>
        {enCours ? "Dépôt…" : "Déposer le rapport"}
      </Button>
      {retour ? (
        <p role="status" className={`text-xs ${retour.ok ? "text-success" : "text-danger"}`}>
          {retour.message}
        </p>
      ) : null}
    </form>
  );
}
