"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { GraduationCap, X } from "lucide-react";
import { etapesPour, etapesPresentes, placerBulle, type Etape } from "@/modules/core/services/tutoriel";

/**
 * Visite guidée de la page affichée : un cadre met en lumière l'élément,
 * une bulle l'explique, « Suivant » passe au suivant. Lancée par le bouton
 * de la barre latérale, et une fois d'elle-même à la première visite.
 */

const CLE_VUE = "tresorerie.visite-vue";
const EVENEMENT = "visite-guidee";

/** Demande l'ouverture de la visite (depuis n'importe quel bouton). */
export function lancerVisite() {
  window.dispatchEvent(new Event(EVENEMENT));
}

export function BoutonVisite({ className }: { className?: string }) {
  return (
    <button type="button" onClick={lancerVisite} title="Visite guidée de la page" aria-label="Visite guidée de la page" className={className}>
      <GraduationCap size={15} strokeWidth={1.75} />
    </button>
  );
}

function cibleDe(e: Etape): HTMLElement | null {
  const tous = [...document.querySelectorAll<HTMLElement>(`[data-tour="${e.cible}"]`)];
  // Le premier élément visible (la barre latérale est masquée sur mobile).
  return tous.find((el) => el.getClientRects().length > 0 && el.offsetParent !== null) ?? null;
}

export function VisiteGuidee() {
  const chemin = usePathname();
  const [etapes, setEtapes] = useState<Etape[] | null>(null);
  const [index, setIndex] = useState(0);
  const [cadre, setCadre] = useState<DOMRect | null>(null);
  // Hauteur réelle de la bulle (mesurée après rendu ; elle dépend du texte).
  const bulle = useRef<HTMLDivElement>(null);
  const [hauteurBulle, setHauteurBulle] = useState(170);
  const dejaVue = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(CLE_VUE) === "1",
    () => true
  );

  const demarrer = useCallback(() => {
    const presentes = etapesPresentes(etapesPour(chemin), (c) => cibleDe({ cible: c, titre: "", texte: "" }) !== null);
    if (presentes.length === 0) return;
    setIndex(0);
    setEtapes(presentes);
  }, [chemin]);

  const fermer = useCallback(() => {
    setEtapes(null);
    setCadre(null);
    localStorage.setItem(CLE_VUE, "1");
  }, []);

  // Bouton de la barre latérale.
  useEffect(() => {
    window.addEventListener(EVENEMENT, demarrer);
    return () => window.removeEventListener(EVENEMENT, demarrer);
  }, [demarrer]);

  // Première visite : une fois, sur la vue d'ensemble.
  useEffect(() => {
    if (dejaVue || chemin !== "/") return;
    const t = window.setTimeout(demarrer, 900);
    return () => window.clearTimeout(t);
  }, [dejaVue, chemin, demarrer]);

  // Suit l'élément ciblé (défilement, redimensionnement).
  useEffect(() => {
    if (!etapes) return;
    const el = cibleDe(etapes[index]);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const mesurer = () => setCadre(el.getBoundingClientRect());
    const t = window.setTimeout(mesurer, 350);
    window.addEventListener("resize", mesurer);
    window.addEventListener("scroll", mesurer, true);
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
      if (e.key === "ArrowRight") setIndex((i) => Math.min(etapes.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", touche);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", mesurer);
      window.removeEventListener("scroll", mesurer, true);
      window.removeEventListener("keydown", touche);
    };
  }, [etapes, index, fermer]);

  useLayoutEffect(() => {
    const h = bulle.current?.offsetHeight;
    if (h && Math.abs(h - hauteurBulle) > 1) setHauteurBulle(h);
  }, [etapes, index, cadre, hauteurBulle]);

  if (!etapes || !cadre) return null;
  const etape = etapes[index];
  const marge = 6;
  const bulleLargeur = Math.min(320, window.innerWidth - 24);
  const place = placerBulle(cadre, { largeur: bulleLargeur, hauteur: hauteurBulle }, { largeur: window.innerWidth, hauteur: window.innerHeight }, marge + 12);
  const derniere = index === etapes.length - 1;
  const fleche =
    place.fleche === undefined
      ? null
      : place.cote === "dessous"
        ? { left: place.fleche - 6, top: -7, borderLeftWidth: 1, borderTopWidth: 1 }
        : place.cote === "dessus"
          ? { left: place.fleche - 6, bottom: -7, borderRightWidth: 1, borderBottomWidth: 1 }
          : { top: place.fleche - 6, left: -7, borderLeftWidth: 1, borderBottomWidth: 1 };

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Visite guidée">
      {/* Fond assombri, percé autour de l'élément (ombre portée géante). */}
      <div className="absolute inset-0" onClick={fermer} />
      <div
        aria-hidden
        className="pointer-events-none absolute rounded-lg ring-2 ring-primary transition-all duration-300"
        style={{
          top: cadre.top - marge,
          left: cadre.left - marge,
          width: cadre.width + marge * 2,
          height: cadre.height + marge * 2,
          boxShadow: "0 0 0 9999px rgba(10, 12, 16, 0.55)",
        }}
      />
      <div
        ref={bulle}
        className="absolute rounded-xl border border-border bg-card p-4 text-sm shadow-xl"
        style={{ width: bulleLargeur, left: place.left, top: place.top }}
      >
        {fleche ? <span aria-hidden className="absolute h-3 w-3 rotate-45 border-border bg-card" style={fleche} /> : null}
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold">{etape.titre}</p>
          <button type="button" onClick={fermer} aria-label="Fermer la visite" className="-mr-1 -mt-1 rounded p-1 text-muted-foreground hover:bg-muted">
            <X size={14} />
          </button>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{etape.texte}</p>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">
            {index + 1} / {etapes.length}
          </span>
          <span className="ml-auto flex gap-1.5">
            {index > 0 ? (
              <button type="button" onClick={() => setIndex(index - 1)} className="h-8 rounded-md px-3 text-xs font-medium hover:bg-muted">
                Précédent
              </button>
            ) : null}
            <button
              type="button"
              autoFocus
              onClick={() => (derniere ? fermer() : setIndex(index + 1))}
              className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
            >
              {derniere ? "Terminer" : "Suivant"}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
