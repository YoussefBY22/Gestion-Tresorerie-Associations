"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Suppression confirmée en deux clics, dans la page.
 *
 * Remplace `window.confirm()`. La boîte native est bloquée par certains
 * navigateurs intégrés — le bouton n'y faisait alors plus rien, sans un mot —
 * et elle interrompt tout pour une question qui tient en un mot.
 *
 * Premier clic : le bouton s'arme et dit ce qu'il va faire. Second clic : il
 * agit. Il se désarme tout seul au bout de quelques secondes, à la touche
 * Échap, ou quand on clique ailleurs : un clic distrait ne supprime rien.
 */
export function BoutonSupprimer({
  action,
  champs,
  objet,
  consequence,
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** Champs cachés envoyés à l'action. */
  champs: Record<string, string>;
  /** Ce qui sera supprimé, pour les lecteurs d'écran : « l'opération Taxi ». */
  objet: string;
  /** Ce que devient l'élément, affiché au survol une fois armé. */
  consequence?: string;
}) {
  const [arme, setArme] = useState(false);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!arme) return;
    const minuterie = window.setTimeout(() => setArme(false), 4000);
    const echap = (e: KeyboardEvent) => e.key === "Escape" && setArme(false);
    const ailleurs = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setArme(false);
    };
    window.addEventListener("keydown", echap);
    window.addEventListener("mousedown", ailleurs);
    return () => {
      window.clearTimeout(minuterie);
      window.removeEventListener("keydown", echap);
      window.removeEventListener("mousedown", ailleurs);
    };
  }, [arme]);

  return (
    <form
      ref={ref}
      action={action}
      onSubmit={(e) => {
        if (!arme) {
          e.preventDefault();
          setArme(true);
        }
      }}
    >
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      {/*
        La place occupée ne change jamais : armé, le libellé s'affiche en
        surimpression vers la gauche. S'il élargissait le bouton, la colonne
        grandirait, le tableau déborderait, et le second clic — donné au même
        endroit que le premier — ne tomberait plus sur le bouton.
      */}
      <div className="relative h-7 w-7">
        <button
          type="submit"
          title={arme ? consequence ?? "Cliquer à nouveau pour supprimer" : "Supprimer"}
          aria-label={arme ? `Confirmer la suppression de ${objet}` : `Supprimer ${objet}`}
          className={cn(
            "absolute right-0 top-0 z-10 flex h-7 items-center justify-end gap-1 whitespace-nowrap rounded-md text-xs transition-colors duration-150",
            arme
              ? "bg-danger pl-2 pr-[7px] font-medium text-white shadow-sm"
              : "w-7 justify-center text-muted-foreground hover:bg-danger/10 hover:text-danger"
          )}
        >
          {arme ? "Supprimer ?" : null}
          <Trash2 size={14} aria-hidden />
        </button>
      </div>
    </form>
  );
}
