"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";

/**
 * Liste longue de cartes : une recherche, et un affichage par tranches.
 *
 * Pour les listes dont chaque élément est une carte riche (un formulaire,
 * des options) plutôt qu'une ligne de tableau. Sans elle, cinquante
 * encaissements à justifier faisaient une page de cinquante cartes, dont
 * on ne voyait jamais la fin.
 */
export function ListeProgressive({
  elements,
  parTranche = 10,
  placeholder = "Rechercher",
  vide,
}: {
  /** `texte` sert à la recherche ; `contenu` est rendu tel quel. */
  elements: { cle: string; texte: string; contenu: React.ReactNode }[];
  parTranche?: number;
  placeholder?: string;
  /** Affiché quand la liste elle-même est vide. */
  vide?: React.ReactNode;
}) {
  const [terme, setTerme] = useState("");
  const [nombre, setNombre] = useState(parTranche);

  const filtres = useMemo(() => {
    const t = terme.trim().toLowerCase();
    return t ? elements.filter((e) => e.texte.toLowerCase().includes(t)) : elements;
  }, [elements, terme]);

  if (elements.length === 0) return <>{vide}</>;

  const visibles = filtres.slice(0, nombre);
  const restants = filtres.length - visibles.length;

  return (
    <div className="space-y-3">
      {elements.length > parTranche ? (
        <div className="flex items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search
              size={15}
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={terme}
              onChange={(e) => {
                setTerme(e.target.value);
                setNombre(parTranche);
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              className="h-9 w-full rounded-lg border border-border bg-card pl-8 pr-8 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
            />
            {terme ? (
              <button
                type="button"
                onClick={() => setTerme("")}
                aria-label="Effacer la recherche"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {terme ? `${filtres.length} sur ${elements.length}` : elements.length}
          </span>
        </div>
      ) : null}

      {filtres.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aucun résultat</p>
      ) : (
        visibles.map((e) => <div key={e.cle}>{e.contenu}</div>)
      )}

      {restants > 0 ? (
        <button
          type="button"
          onClick={() => setNombre((n) => n + parTranche * 2)}
          className="h-9 w-full rounded-lg border border-dashed border-border text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Afficher plus ({restants})
        </button>
      ) : null}
    </div>
  );
}
