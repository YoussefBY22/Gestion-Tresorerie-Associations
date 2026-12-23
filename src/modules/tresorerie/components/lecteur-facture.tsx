"use client";

import { useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { ScannerPiece } from "@/components/ui/scanner-piece";
import { analyserFacture, type FactureLue } from "@/modules/tresorerie/services/lecture-facture";

/**
 * « Lire une facture » : on photographie la facture du fournisseur, elle est
 * redressée puis lue dans le navigateur (OCR tesseract, servi par
 * l'application : rien ne part ailleurs), et les champs du formulaire se
 * remplissent. La personne vérifie avant d'enregistrer — l'OCR propose, il
 * ne décide pas. La facture reste l'original du fournisseur : on n'en fait
 * pas un document modifiable.
 */
export function LecteurFacture({ fournisseursConnus = [] }: { fournisseursConnus?: string[] }) {
  const ancre = useRef<HTMLSpanElement>(null);
  const [etat, setEtat] = useState<{ etape: "lecture" | "fini" | "erreur"; progression?: number; lue?: FactureLue; message?: string } | null>(null);

  async function lire(jpeg: Blob) {
    setEtat({ etape: "lecture", progression: 0 });
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("fra", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr",
        langPath: "/ocr",
        gzip: true,
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") setEtat({ etape: "lecture", progression: m.progress });
        },
      });
      // Agrandie et contrastée avant lecture (petite photo, papier teinté).
      const { preparerImage } = await import("@/modules/tresorerie/services/extraction-releve");
      const { data } = await worker.recognize(await preparerImage(jpeg));
      await worker.terminate();
      const lue = analyserFacture(data.text, fournisseursConnus);
      remplir(lue);
      setEtat({ etape: "fini", lue });
    } catch (err) {
      setEtat({ etape: "erreur", message: err instanceof Error ? err.message : String(err) });
    }
  }

  function remplir(lue: FactureLue) {
    const form = ancre.current?.closest("form");
    if (!form) return;
    const poser = (nom: string, valeur: string | number | undefined) => {
      const champ = form.querySelector<HTMLInputElement>(`[name="${nom}"]`);
      if (!champ || valeur === undefined || valeur === "") return;
      champ.value = String(valeur);
      champ.dispatchEvent(new Event("input", { bubbles: true }));
    };
    poser("fournisseur", lue.fournisseur);
    poser("reference", lue.reference);
    poser("date", lue.date);
    poser("montantHT", lue.montantHT);
    poser("tauxTVA", lue.tauxTVA);
    poser("timbreFiscal", lue.timbreFiscal);
    // TVA lue qui n'est pas HT × taux (plusieurs taux, partie exonérée) :
    // elle est reprise telle quelle, le calcul la ferait fausse.
    if (lue.tva !== undefined && lue.montantHT !== undefined) {
      const calculee = (lue.montantHT * (lue.tauxTVA ?? 19)) / 100;
      if (Math.abs(calculee - lue.tva) > 0.01) poser("montantTVA", lue.tva);
    }
  }

  const trouves = etat?.lue
    ? (
        [
          ["fournisseur", "fournisseur"],
          ["reference", "n°"],
          ["date", "date"],
          ["montantHT", "HT"],
          ["tauxTVA", "taux"],
          ["tva", "TVA"],
          ["timbreFiscal", "timbre"],
        ] as [keyof FactureLue, string][]
      ).filter(([k]) => etat.lue?.[k] !== undefined)
    : [];

  return (
    <span ref={ancre} className="flex flex-wrap items-center gap-2 sm:col-span-2">
      <ScannerPiece libelle="Lire une facture (photo)" libelleValider="Lire la facture" surImage={lire} />
      {etat?.etape === "lecture" ? (
        <span className="text-xs text-muted-foreground" role="status">
          Lecture… {Math.round((etat.progression ?? 0) * 100)} %
        </span>
      ) : etat?.etape === "fini" ? (
        <span className="inline-flex items-center gap-1 text-xs text-success" role="status">
          <Sparkles size={12} aria-hidden />
          {trouves.length
            ? `Rempli : ${trouves.map(([, l]) => l).join(", ")}. Vérifiez avant d'enregistrer.`
            : "Rien de lisible : saisissez à la main."}
          {etat.lue?.matriculeFiscal ? ` MF ${etat.lue.matriculeFiscal}` : ""}
        </span>
      ) : etat?.etape === "erreur" ? (
        <span className="text-xs text-danger" role="alert">Lecture impossible : {etat.message}</span>
      ) : null}
    </span>
  );
}
