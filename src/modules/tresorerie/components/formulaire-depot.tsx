"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { marquerDeclarationDeposee } from "@/modules/tresorerie/actions/fiscal";
import { ScannerPiece } from "@/components/ui/scanner-piece";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Enregistrement du dépôt d'une déclaration : la référence, et la quittance
 * de la recette des finances photographiée (gardée en PDF, telle quelle —
 * c'est une pièce d'un tiers, jamais un modèle modifiable).
 */
export function FormulaireDepot({ mois }: { mois: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const [jointe, setJointe] = useState(false);
  return (
    <form action={marquerDeclarationDeposee} className="space-y-2">
      <input type="hidden" name="mois" value={mois} />
      <Input name="preuveRef" required minLength={2} placeholder="Référence du dépôt" />
      <input ref={champ} type="file" name="quittance" accept="application/pdf" className="hidden" />
      <div className="flex items-center gap-2">
        <ScannerPiece
          libelle={jointe ? "Reprendre la quittance" : "Photographier la quittance"}
          nomFichier={`quittance-${mois}`}
          surPdf={(f) => {
            const transfert = new DataTransfer();
            transfert.items.add(f);
            if (champ.current) champ.current.files = transfert.files;
            setJointe(true);
          }}
        />
        {jointe ? (
          <span className="inline-flex items-center gap-1 text-xs text-success">
            <Check size={12} aria-hidden /> Jointe
          </span>
        ) : null}
      </div>
      <Button type="submit" className="w-full">
        Enregistrer le dépôt
      </Button>
    </form>
  );
}
