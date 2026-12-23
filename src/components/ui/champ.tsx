import * as React from "react";
import { cn } from "@/lib/utils";
import { Aide } from "@/components/ui/aide";

/**
 * Un champ de formulaire libellé : même forme dans tous les panneaux.
 *
 * Le libellé est toujours au-dessus, jamais dans le placeholder : un
 * placeholder disparaît dès qu'on tape, et l'on ne sait plus ce qu'on
 * remplit. « facultatif » se lit à droite ; l'explication éventuelle va
 * dans le « ? ».
 */
export function Champ({
  libelle,
  facultatif,
  aide,
  children,
  className,
}: {
  libelle: string;
  facultatif?: boolean;
  aide?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="flex items-baseline justify-between gap-2 text-[13px] font-medium">
        <span className="inline-flex items-center gap-1.5">
          {libelle}
          {aide ? <Aide texte={aide} taille={13} /> : null}
        </span>
        {facultatif ? (
          <span className="text-xs font-normal text-muted-foreground">facultatif</span>
        ) : null}
      </span>
      {children}
    </label>
  );
}

/** Liste déroulante à la même hauteur que `Input`. */
export function Liste({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    />
  );
}
