"use client";

import { Check, X } from "lucide-react";

/**
 * Pièces communes aux tableaux de registres (dons, fournisseurs, chèques et
 * dettes) : la paire valider / annuler d'une correction en ligne, et le bloc
 * des pièces justificatives ouvert sur toute la largeur.
 */

/** Valider / annuler une correction en ligne : même paire dans tous les registres. */
export function BoutonsCorrection({ fermer }: { fermer: () => void }) {
  return (
    <span className="ml-auto flex items-center gap-1">
      <button
        type="submit"
        title="Enregistrer la correction"
        aria-label="Enregistrer la correction"
        className="flex h-8 w-8 items-center justify-center rounded-md text-success transition-colors hover:bg-success/10"
      >
        <Check size={15} />
      </button>
      <button
        type="button"
        title="Annuler"
        aria-label="Annuler la correction"
        onClick={fermer}
        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted"
      >
        <X size={15} />
      </button>
    </span>
  );
}

/** Les pièces d'une ligne, ouvertes sur toute la largeur du tableau. */
export function PanneauPieces({
  titre,
  fermer,
  children,
}: {
  titre: string;
  fermer: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-medium">Pièces · {titre}</p>
        <button
          type="button"
          onClick={fermer}
          aria-label="Fermer les pièces"
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X size={14} />
        </button>
      </div>
      {children}
    </div>
  );
}
