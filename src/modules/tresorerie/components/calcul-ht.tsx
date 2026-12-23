"use client";

import { useRef } from "react";

/**
 * « J'ai le TTC » : le montant TTC imprimé sur la facture remplit le HT
 * du formulaire, d'après le taux de TVA, le timbre et les autres taxes
 * saisis (HT = (TTC − timbre − autres taxes) ÷ (1 + taux)).
 */
export function CalculHT() {
  const ancre = useRef<HTMLLabelElement>(null);
  function calculer(ttc: number) {
    const form = ancre.current?.closest("form");
    if (!form || !Number.isFinite(ttc) || ttc <= 0) return;
    const lire = (nom: string, defaut: number) => {
      const v = Number((form.querySelector<HTMLInputElement>(`[name="${nom}"]`)?.value ?? "").replace(",", "."));
      return Number.isFinite(v) && (form.querySelector<HTMLInputElement>(`[name="${nom}"]`)?.value ?? "") !== "" ? v : defaut;
    };
    const taux = lire("tauxTVA", 19);
    const ht = (ttc - lire("timbreFiscal", 1) - lire("autresTaxes", 0)) / (1 + taux / 100);
    const champ = form.querySelector<HTMLInputElement>('[name="montantHT"]');
    if (champ && ht > 0) {
      champ.value = String(Math.round(ht * 1000) / 1000);
      champ.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  return (
    <label ref={ancre} className="block text-sm" title="Saisissez le TTC imprimé sur la facture : le HT se calcule avec le taux, le timbre et les autres taxes.">
      Vous avez le TTC ? <span className="text-muted-foreground">(calcule le HT)</span>
      <input
        type="number"
        step="0.001"
        min={0}
        placeholder="Montant TTC de la facture"
        onChange={(e) => calculer(Number(e.target.value))}
        className="mt-1 h-9 w-full rounded-md border border-border bg-card px-3 text-sm"
      />
    </label>
  );
}
