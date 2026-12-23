"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Onglets de section : quand plusieurs pages forment un même espace (les
 * rapports, leurs modèles, la stratégie…), la même barre en haut de chacune.
 * Elle remplaçait des boutons d'en-tête qui renvoyaient de page en page, et
 * dont aucun ne disait où l'on se trouvait.
 */
export function Onglets({
  onglets,
}: {
  onglets: { href: string; libelle: string; exact?: boolean }[];
}) {
  const chemin = usePathname();
  return (
    <nav className="-mt-2 mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none]" aria-label="Sections">
      {onglets.map((o) => {
        const actif = o.exact ? chemin === o.href : chemin === o.href || chemin.startsWith(`${o.href}/`);
        return (
          <Link
            key={o.href}
            href={o.href}
            aria-current={actif ? "page" : undefined}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
              actif
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {o.libelle}
          </Link>
        );
      })}
    </nav>
  );
}

/** Les quatre pages de l'espace Rapports. */
export const ONGLETS_RAPPORTS = [
  { href: "/tresorerie/documentation", libelle: "Vue d'ensemble", exact: true },
  { href: "/tresorerie/documentation/modeles", libelle: "Modèles" },
  { href: "/tresorerie/documentation/strategie", libelle: "Stratégie" },
  { href: "/tresorerie/documentation/mandats", libelle: "Comparaison des exercices" },
];

/** Les pages d'administration. */
export const ONGLETS_ADMIN = [
  { href: "/admin/utilisateurs", libelle: "Comptes" },
  { href: "/admin/mandats", libelle: "Exercices" },
  { href: "/admin/parametrage", libelle: "Paramétrage" },
];
