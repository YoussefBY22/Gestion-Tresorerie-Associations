import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Aide } from "@/components/ui/aide";

/**
 * En-tête de page.
 *
 * Trois règles, qui viennent d'un défaut constaté : chaque page portait un
 * paragraphe d'explication permanent, parfois deux lignes de justification
 * métier. Personne ne les lit après la première semaine, et ils repoussent
 * le contenu utile sous la ligne de flottaison.
 *
 * - **`meta`** porte des *faits*, pas des explications : « Exercice
 *   2026-2027 », « 42 pièces ». Une ligne, courte, discrète.
 * - **`aide`** porte l'explication, dans une infobulle derrière un « ? ».
 *   Disponible pour qui la cherche, invisible pour qui ne la cherche pas.
 * - **`actions`** : une seule action principale. Les autres passent en
 *   `variant="outline"`, sinon plus rien ne ressort.
 */
export function PageHeader({
  title,
  meta,
  aide,
  retour,
  actions,
}: {
  title: string;
  /** Faits courts : exercice, compteur, période. Jamais une phrase d'explication. */
  meta?: React.ReactNode;
  /** Explication, affichée au survol d'un « ? ». */
  aide?: string;
  /**
   * Page parente, affichée en fil d'Ariane au-dessus du titre. Un retour
   * n'est jamais l'action principale d'une page : il n'a pas sa place parmi
   * les boutons d'action.
   */
  retour?: { href: string; libelle: string };
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        {retour ? (
          <Link
            href={retour.href}
            className="mb-1 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft size={14} aria-hidden />
            {retour.libelle}
          </Link>
        ) : null}
        <div className="flex items-center gap-1.5" data-tour="titre-page">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {title}
          </h1>
          {aide ? (
            <Aide texte={aide} />
          ) : null}
        </div>
        {meta ? (
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
            {meta}
          </p>
        ) : null}
      </div>
      {actions ? (
        // Sur téléphone, les boutons passent à la ligne plutôt que de sortir de l'écran.
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0" data-tour="actions-page">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
