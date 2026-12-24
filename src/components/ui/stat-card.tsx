import * as React from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Carte de chiffre clé.
 *
 * Trois défauts corrigés ici, qui se voyaient sur tous les tableaux de bord :
 *
 * - **Le montant était tronqué** (`truncate`) : un solde à six chiffres
 *   sortait en « 124 5… DT ». Un chiffre de trésorerie coupé est un chiffre
 *   faux. Il ne passe plus jamais à la ligne et n'est jamais coupé ; c'est la
 *   grille qui s'adapte, pas le nombre.
 * - **Chaque carte portait une pastille de couleur d'accent.** Quatre
 *   pastilles identiques, c'est l'accent partout, donc nulle part. L'icône est
 *   désormais discrète ; l'accent est réservé à la carte marquée `principale`.
 * - **Les chiffres ne s'alignaient pas** d'une carte à l'autre. Ils sont en
 *   chiffres tabulaires : chaque chiffre a la même largeur.
 */

export type Variation = {
  /** Texte déjà formaté : « +8,4 % », « −1 200 DT ». */
  valeur: string;
  /** Le sens comptable, pas le signe : une dépense qui baisse est bonne. */
  sens: "positif" | "negatif" | "neutre";
  /** Référence de la comparaison : « vs octobre ». */
  libelle?: string;
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  variation,
  principale = false,
  alerte = false,
  href,
  className,
}: {
  label: string;
  value: React.ReactNode;
  /** Une ligne de contexte, courte. */
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  variation?: Variation;
  /** La carte qui compte le plus sur l'écran. Une seule par écran. */
  principale?: boolean;
  /** Quelque chose demande une action (retard, pièce manquante). */
  alerte?: boolean;
  /** La carte entière mène à la liste qui détaille ce chiffre. */
  href?: string;
  className?: string;
}) {
  const Racine = href ? Link : "div";
  return (
    <Racine
      href={href as string}
      data-tour={principale ? "chiffre-cle" : undefined}
      className={cn(
        href && "group transition-colors duration-150 hover:border-primary/50 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        // `@container` : le chiffre se dimensionne sur la largeur de SA carte
        // (unités cqi), pas sur celle de l'écran — dans une grille de trois
        // sur un écran étroit, il rétrécit au lieu de déborder.
        "@container flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4",
        principale ? "border-primary/40" : "border-border",
        alerte && !principale && "border-danger/40",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground" title={label}>
          {label}
        </p>
        {href && !icon ? (
          <ChevronRight size={14} aria-hidden className="shrink-0 text-muted-foreground/50 transition-colors group-hover:text-foreground" />
        ) : null}
        {icon ? (
          <span
            aria-hidden
            className={cn(
              "shrink-0",
              alerte ? "text-danger" : "text-muted-foreground/70"
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>

      <p
        className={cn(
          // Même corps pour toutes les cartes : un chiffre plus grand débordait
          // de sa carte dans une grille de quatre. La carte principale se
          // distingue par sa bordure d'accent.
          "whitespace-nowrap text-[clamp(1rem,9cqi,1.5rem)] font-semibold leading-none tracking-tight tabular-nums",
          alerte && "text-danger"
        )}
      >
        {value}
      </p>

      {variation || hint ? (
        <div className="flex min-w-0 items-center gap-1.5 text-xs">
          {variation ? (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 font-medium tabular-nums",
                variation.sens === "positif" && "bg-success/10 text-success",
                variation.sens === "negatif" && "bg-danger/10 text-danger",
                variation.sens === "neutre" && "bg-muted text-muted-foreground"
              )}
            >
              {variation.sens === "positif" ? (
                <ArrowUpRight size={12} aria-hidden />
              ) : variation.sens === "negatif" ? (
                <ArrowDownRight size={12} aria-hidden />
              ) : null}
              {variation.valeur}
            </span>
          ) : null}
          {variation?.libelle ? (
            <span className="truncate text-muted-foreground">
              {variation.libelle}
            </span>
          ) : null}
          {hint && !variation?.libelle ? (
            <span className="truncate text-muted-foreground">{hint}</span>
          ) : null}
        </div>
      ) : null}
    </Racine>
  );
}
