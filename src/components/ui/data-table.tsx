"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { versCsv, telechargerCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Table de données — la même sur toutes les listes de l'application.
 *
 * Recherche, filtres, tri par colonne, pagination et export CSV. Elle doit
 * rester lisible avec des centaines de lignes : une ligne tient sur une
 * seule hauteur de 40 px, les montants s'alignent à droite en chiffres
 * tabulaires, et ce qui dépasse est coupé avec son texte complet au survol.
 *
 * Deux possibilités au-delà de la simple liste :
 * - `edition` : une ligne peut basculer en saisie, sur toute la largeur,
 *   pour être corrigée sur place ;
 * - `resume` : un bandeau qui totalise **les lignes filtrées**, pour qu'un
 *   filtre sur « Caisse » donne aussitôt le total de la caisse.
 */

export type ColonneTable<T> = {
  cle: string;
  libelle: string;
  rendu: (ligne: T) => React.ReactNode;
  /** Valeur comparable pour le tri par clic sur l'en-tête ; colonne non triable si absent. */
  valeurTri?: (ligne: T) => string | number | Date;
  /** Valeur texte pour l'export CSV ; par défaut on n'exporte pas la colonne. */
  valeurCsv?: (ligne: T) => string | number;
  /** Les montants et quantités s'alignent à droite, pour se lire en colonne. */
  alignement?: "gauche" | "droite";
  /**
   * Colonne réservée à l'export : absente de l'écran, présente dans le CSV.
   * Pour garder une information utile au tableur sans charger la liste.
   */
  exportSeulement?: boolean;
  className?: string;
};

export type FiltreTable<T> = {
  cle: string;
  libelle: string;
  options: { valeur: string; libelle: string }[];
  predicat: (ligne: T, valeur: string) => boolean;
};

/*
 * Mémoire des filtres dans le stockage du navigateur.
 *
 * Lue par `useSyncExternalStore` : le serveur rend la table sans filtre
 * (il ne connaît pas ce stockage), l'hydratation reprend exactement ce
 * rendu, puis la table se met à jour avec les filtres mémorisés — sans
 * décalage entre les deux HTML, et sans état recopié dans un effet.
 *
 * L'instantané est la chaîne brute, pas l'objet : une chaîne identique est
 * égale à elle-même, ce qui évite de redessiner à chaque lecture.
 */
const ecouteursMemoire = new Set<() => void>();

function abonnerMemoire(rappel: () => void) {
  ecouteursMemoire.add(rappel);
  window.addEventListener("storage", rappel);
  return () => {
    ecouteursMemoire.delete(rappel);
    window.removeEventListener("storage", rappel);
  };
}

function lireMemoireBrute(cle: string | undefined): string {
  if (!cle) return "";
  try {
    return window.localStorage.getItem(`table:${cle}`) ?? "";
  } catch {
    return "";
  }
}

function ecrireMemoire(cle: string, valeurs: Record<string, string>) {
  try {
    window.localStorage.setItem(`table:${cle}`, JSON.stringify(valeurs));
  } catch {
    // Stockage refusé (navigation privée) : les filtres ne survivront pas
    // à la visite, mais ils s'appliquent tout de même.
  }
  ecouteursMemoire.forEach((rappel) => rappel());
}

/** Numéros de page à afficher : la première, la dernière, et autour de la courante. */
function pagesVisibles(courante: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "…")[] = [1];
  const debut = Math.max(2, courante - 1);
  const fin = Math.min(total - 1, courante + 1);
  if (debut > 2) pages.push("…");
  for (let p = debut; p <= fin; p++) pages.push(p);
  if (fin < total - 1) pages.push("…");
  pages.push(total);
  return pages;
}

export function DataTable<T>({
  lignes,
  cleLigne,
  colonnes,
  rechercheTexte,
  placeholderRecherche = "Rechercher",
  filtres = [],
  lienLigne,
  surClicLigne,
  exportCsv,
  parPage = 25,
  titreVide = "Aucun élément",
  descriptionVide,
  actionVide,
  icone,
  actionsLigne,
  edition,
  actionsEnColonne = false,
  rechercheInitiale,
  resume,
  cleMemoire,
  triInitial,
  filtresInitiaux,
}: {
  lignes: T[];
  cleLigne: (ligne: T) => string;
  colonnes: ColonneTable<T>[];
  rechercheTexte?: (ligne: T) => string;
  placeholderRecherche?: string;
  filtres?: FiltreTable<T>[];
  /** La ligne entière mène à cette page. */
  lienLigne?: (ligne: T) => string | undefined;
  /** Sans page dédiée : le clic sur la ligne ouvre sa saisie (correction…). */
  surClicLigne?: (ligne: T) => void;
  exportCsv?: { nomFichier: string };
  parPage?: number;
  titreVide?: string;
  descriptionVide?: string;
  actionVide?: React.ReactNode;
  icone?: React.ReactNode;
  /** Boutons de fin de ligne, visibles au survol. */
  actionsLigne?: (ligne: T) => React.ReactNode;
  /** La ligne dont la clé correspond s'affiche en saisie, sur toute la largeur. */
  edition?: { cle: string | null; rendu: (ligne: T) => React.ReactNode };
  /** Bandeau calculé sur les lignes filtrées. */
  resume?: (filtrees: T[]) => React.ReactNode;
  /** Clé de mémorisation des filtres d'une visite à l'autre. */
  cleMemoire?: string;
  triInitial?: { cle: string; sens: 1 | -1 };
  /**
   * Actions dans une vraie colonne étroite plutôt qu'en surimpression. Pour
   * deux ou trois icônes, quand la dernière colonne porte elle-même un
   * bouton (« Ajouter » une pièce) : la surimpression le recouvrait, et le
   * clic tombait sur la corbeille.
   */
  actionsEnColonne?: boolean;
  /** Recherche pré-remplie (lien « voir l'opération » depuis la feuille de caisse). */
  rechercheInitiale?: string;
  /**
   * Filtres imposés par l'adresse (`?statut=RETARD`) : une carte ou une
   * alerte qui mène ici arrive sur la liste déjà filtrée. Ils remplacent
   * les filtres mémorisés.
   */
  filtresInitiaux?: Record<string, string>;
}) {
  const router = useRouter();
  const [terme, setTerme] = useState(rechercheInitiale ?? "");
  /*
   * Les filtres peuvent aussi venir de l'adresse : `?etat=retard` filtre la
   * colonne « etat ». Seules les valeurs proposées par le filtre (ou une
   * valeur vide, qui l'efface) sont prises : un paramètre de la page qui
   * porterait le même nom pour autre chose n'y touche pas.
   */
  const adresse = useSearchParams();
  const depuisAdresse: Record<string, string> = {};
  for (const f of filtres) {
    const v = adresse?.get(f.cle);
    if (v === null || v === undefined) continue;
    if (v === "" || f.options.some((o) => o.valeur === v)) depuisAdresse[f.cle] = v;
  }
  const effectifs = filtresInitiaux ?? (Object.keys(depuisAdresse).length ? depuisAdresse : undefined);
  const imposes = effectifs ? JSON.stringify(effectifs) : "";
  const [filtresLocaux, setFiltresLocaux] = useState<Record<string, string>>(() => (imposes ? (JSON.parse(imposes) as Record<string, string>) : {}));
  // Une nouvelle adresse sur la même page (clic sur une autre carte) refiltre.
  const [dernierImpose, setDernierImpose] = useState(imposes);
  if (imposes !== dernierImpose) {
    setDernierImpose(imposes);
    if (imposes && !cleMemoire) setFiltresLocaux(JSON.parse(imposes) as Record<string, string>);
  }
  useEffect(() => {
    if (imposes && cleMemoire) ecrireMemoire(cleMemoire, JSON.parse(imposes) as Record<string, string>);
  }, [imposes, cleMemoire]);
  const [tri, setTri] = useState<{ cle: string; sens: 1 | -1 } | null>(triInitial ?? null);
  const [page, setPage] = useState(1);

  const memoireBrute = useSyncExternalStore(
    abonnerMemoire,
    () => lireMemoireBrute(cleMemoire),
    () => imposes
  );
  const valeursFiltres = useMemo<Record<string, string>>(() => {
    if (!cleMemoire) return filtresLocaux;
    try {
      return memoireBrute ? (JSON.parse(memoireBrute) as Record<string, string>) : {};
    } catch {
      return {};
    }
  }, [cleMemoire, memoireBrute, filtresLocaux]);

  function definirFiltres(valeurs: Record<string, string>) {
    if (cleMemoire) ecrireMemoire(cleMemoire, valeurs);
    else setFiltresLocaux(valeurs);
  }

  const colonnesCsv = useMemo(() => colonnes.filter((c) => c.valeurCsv), [colonnes]);
  const colonnesVisibles = useMemo(
    () => colonnes.filter((c) => !c.exportSeulement),
    [colonnes]
  );

  const filtrees = useMemo(() => {
    let resultat = lignes;
    if (terme.trim().length > 0 && rechercheTexte) {
      const t = terme.trim().toLowerCase();
      resultat = resultat.filter((l) => rechercheTexte(l).toLowerCase().includes(t));
    }
    for (const f of filtres) {
      const v = valeursFiltres[f.cle];
      if (v) resultat = resultat.filter((l) => f.predicat(l, v));
    }
    if (tri) {
      const colonne = colonnes.find((c) => c.cle === tri.cle);
      if (colonne?.valeurTri) {
        resultat = [...resultat].sort((a, b) => {
          const va = colonne.valeurTri!(a);
          const vb = colonne.valeurTri!(b);
          if (va < vb) return -1 * tri.sens;
          if (va > vb) return 1 * tri.sens;
          return 0;
        });
      }
    }
    return resultat;
  }, [lignes, terme, rechercheTexte, filtres, valeursFiltres, tri, colonnes]);

  const totalPages = Math.max(1, Math.ceil(filtrees.length / parPage));
  const pageBornee = Math.min(page, totalPages);
  const debut = (pageBornee - 1) * parPage;
  const visibles = filtrees.slice(debut, debut + parPage);
  const filtreActif = terme.trim().length > 0 || Object.values(valeursFiltres).some(Boolean);
  const nbColonnes = colonnesVisibles.length + (actionsLigne ? 1 : 0);

  function changerFiltre(cle: string, valeur: string) {
    definirFiltres({ ...valeursFiltres, [cle]: valeur });
    setPage(1);
  }

  function toutEffacer() {
    setTerme("");
    definirFiltres({});
    setPage(1);
  }

  function changerTri(colonne: ColonneTable<T>) {
    if (!colonne.valeurTri) return;
    setTri((prev) =>
      prev?.cle === colonne.cle
        ? { cle: colonne.cle, sens: prev.sens === 1 ? -1 : 1 }
        : { cle: colonne.cle, sens: 1 }
    );
  }

  function exporter() {
    if (!exportCsv) return;
    const entetes = colonnesCsv.map((c) => c.libelle);
    const donnees = filtrees.map((l) => colonnesCsv.map((c) => c.valeurCsv!(l)));
    telechargerCsv(exportCsv.nomFichier, versCsv(entetes, donnees));
  }

  if (lignes.length === 0) {
    return (
      <EmptyState
        icon={icone}
        title={titreVide}
        description={descriptionVide}
        action={actionVide}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* ---------- Barre d'outils ---------- */}
      <div className="flex flex-wrap items-center gap-2">
        {rechercheTexte ? (
          <div className="relative w-full max-w-[16rem]" data-tour="recherche">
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
                setPage(1);
              }}
              placeholder={placeholderRecherche}
              aria-label={placeholderRecherche}
              className="h-9 w-full rounded-lg border border-border bg-card pl-8 pr-8 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
            />
            {terme ? (
              <button
                type="button"
                onClick={() => {
                  setTerme("");
                  setPage(1);
                }}
                aria-label="Effacer la recherche"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        ) : null}

        {filtres.map((f) => {
          const actif = Boolean(valeursFiltres[f.cle]);
          return (
            <select
              key={f.cle}
              data-tour={f === filtres[0] ? "filtres" : undefined}
              value={valeursFiltres[f.cle] ?? ""}
              onChange={(e) => changerFiltre(f.cle, e.target.value)}
              aria-label={f.libelle}
              className={cn(
                // Plafonnée : une option longue (« Internet et téléphone ») élargissait
                // la liste au point de renvoyer l'export à la ligne.
                "h-9 max-w-[9.5rem] rounded-lg border bg-card px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                actif ? "border-primary/50 text-foreground" : "border-border text-muted-foreground"
              )}
            >
              <option value="">{f.libelle}</option>
              {f.options.map((o) => (
                <option key={o.valeur} value={o.valeur}>
                  {o.libelle}
                </option>
              ))}
            </select>
          );
        })}

        {filtreActif ? (
          <button
            type="button"
            onClick={toutEffacer}
            className="h-9 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Effacer
          </button>
        ) : null}

        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {filtreActif ? `${filtrees.length} sur ${lignes.length}` : `${lignes.length}`}
          </span>
          {exportCsv ? (
            <Button type="button" variant="outline" size="sm" onClick={exporter} data-tour="exporter">
              <Download size={14} aria-hidden /> Exporter
            </Button>
          ) : null}
        </div>
      </div>

      {resume && filtrees.length > 0 ? resume(filtrees) : null}

      {filtrees.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
          <p className="text-sm text-muted-foreground">Aucun résultat</p>
          <Button type="button" variant="outline" size="sm" onClick={toutEffacer}>
            Effacer les filtres
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            {/*
              Disposition fixe : les colonnes de largeur fixée la gardent, les
              autres se partagent le reste, et un texte trop long est coupé avec
              son texte complet au survol. En disposition automatique, une
              seule raison sociale un peu longue élargissait sa colonne et
              faisait déborder tout le tableau. Sous 720 px, il défile plutôt
              que d'écraser ses colonnes jusqu'à l'illisible.
            */}
            <table className="w-full min-w-[720px] table-fixed text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                  {colonnesVisibles.map((c) => {
                    const actif = tri?.cle === c.cle;
                    return (
                      <th
                        key={c.cle}
                        scope="col"
                        aria-sort={
                          actif ? (tri!.sens === 1 ? "ascending" : "descending") : undefined
                        }
                        className={cn(
                          "h-9 whitespace-nowrap px-3 font-medium first:pl-4",
                          c.alignement === "droite" && "text-right",
                          c.className
                        )}
                      >
                        {c.valeurTri ? (
                          <button
                            type="button"
                            onClick={() => changerTri(c)}
                            className={cn(
                              "inline-flex items-center gap-1 transition-colors hover:text-foreground",
                              actif && "text-foreground"
                            )}
                          >
                            {c.libelle}
                            {actif ? (
                              tri!.sens === 1 ? (
                                <ArrowUp size={12} aria-hidden />
                              ) : (
                                <ArrowDown size={12} aria-hidden />
                              )
                            ) : null}
                          </button>
                        ) : (
                          c.libelle
                        )}
                      </th>
                    );
                  })}
                  {actionsLigne ? (
                    <th
                      className={actionsEnColonne ? "w-20 p-0" : "w-0 p-0"}
                      aria-label="Actions"
                    />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {visibles.map((ligne) => {
                  const cle = cleLigne(ligne);
                  if (edition && edition.cle === cle) {
                    return (
                      <tr key={cle} className="border-b border-border bg-muted/40 last:border-0">
                        <td colSpan={nbColonnes} className="px-4 py-3">
                          {edition.rendu(ligne)}
                        </td>
                      </tr>
                    );
                  }
                  const href = lienLigne?.(ligne);
                  const cliquable = Boolean(href || surClicLigne);
                  return (
                    <tr
                      key={cle}
                      onClick={
                        cliquable
                          ? (e) => {
                              // Un clic sur un bouton ou un lien de la ligne
                              // garde son propre effet.
                              if ((e.target as HTMLElement).closest("a,button,input,select,form,label")) return;
                              if (href) router.push(href);
                              else surClicLigne?.(ligne);
                            }
                          : undefined
                      }
                      className={cn(
                        "group h-10 border-b border-border/70 transition-colors duration-150 last:border-0 hover:bg-muted/50",
                        cliquable && "cursor-pointer"
                      )}
                    >
                      {colonnesVisibles.map((c, i) => (
                        <td
                          key={c.cle}
                          className={cn(
                            "truncate whitespace-nowrap px-3 first:pl-4",
                            c.alignement === "droite" && "text-right tabular-nums",
                            c.className
                          )}
                        >
                          {i === 0 && href ? (
                            <Link href={href} className="font-medium hover:underline">
                              {c.rendu(ligne)}
                            </Link>
                          ) : (
                            c.rendu(ligne)
                          )}
                        </td>
                      ))}
                      {actionsLigne && actionsEnColonne ? (
                        <td className="w-20 pr-2">
                          <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                            {actionsLigne(ligne)}
                          </div>
                        </td>
                      ) : actionsLigne ? (
                        /*
                         * Colonne de largeur nulle, collée au bord droit : les
                         * actions s'affichent en surimpression sur la fin de la
                         * ligne survolée. Une colonne invisible réservait sinon
                         * sa place — 200 px pour « Encaisser » et cinq icônes —
                         * et faisait déborder le tableau sur un écran portable.
                         */
                        /*
                         * Sur un écran tactile, rien ne se survole : les actions
                         * y deviennent une vraie colonne, toujours visible.
                         */
                        <td className="sticky right-0 w-0 p-0 [@media(hover:none)]:static [@media(hover:none)]:w-auto [@media(hover:none)]:px-1">
                          <div className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 opacity-0 shadow-sm transition-opacity duration-150 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:translate-y-0 [@media(hover:none)]:justify-end [@media(hover:none)]:border-0 [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100 [@media(hover:none)]:shadow-none">
                            {actionsLigne(ligne)}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {debut + 1}–{debut + visibles.length} sur {filtrees.length}
              </span>
              <nav aria-label="Pagination" className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={pageBornee <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Page précédente"
                  className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                {pagesVisibles(pageBornee, totalPages).map((p, i) =>
                  p === "…" ? (
                    <span key={`e${i}`} className="px-1">
                      …
                    </span>
                  ) : (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      aria-current={p === pageBornee ? "page" : undefined}
                      className={cn(
                        "h-7 min-w-7 rounded-md px-1.5 tabular-nums transition-colors",
                        p === pageBornee
                          ? "border border-border bg-card font-medium text-foreground"
                          : "hover:bg-muted"
                      )}
                    >
                      {p}
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={pageBornee >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Page suivante"
                  className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </nav>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
