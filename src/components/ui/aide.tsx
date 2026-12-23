"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

/**
 * Le « ? » d'aide : l'explication au survol, jamais en paragraphe permanent.
 * Même forme dans un en-tête de page, de carte ou de champ.
 *
 * L'infobulle native (`title`) mettait près d'une seconde à paraître et ne
 * réagissait pas au clic : on cliquait, rien ne venait, on concluait que
 * l'aide était cassée. Ici la bulle s'ouvre tout de suite au survol, au clic
 * et au toucher (téléphone), et se referme au départ du pointeur, au clic
 * ailleurs ou sur Échap. Elle est positionnée en `fixed` et tenue dans
 * l'écran : près d'un bord, elle ne déborde pas.
 */
export function Aide({ texte, taille = 14 }: { texte: string; taille?: number }) {
  const [ouverte, setOuverte] = useState(false);
  const [epinglee, setEpinglee] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    largeur: number;
    dessous: boolean;
  } | null>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const id = useId();

  const placer = useCallback(() => {
    const r = bouton.current?.getBoundingClientRect();
    if (!r) return;
    const largeur = Math.min(280, window.innerWidth - 16);
    const left = Math.min(
      Math.max(8, r.left + r.width / 2 - largeur / 2),
      window.innerWidth - largeur - 8
    );
    // Sous l'icône, sauf si la place manque en bas de l'écran.
    const dessous = r.bottom + 120 < window.innerHeight;
    setPosition({ top: dessous ? r.bottom + 6 : r.top - 6, left, largeur, dessous });
  }, []);

  const ouvrir = useCallback(() => {
    placer();
    setOuverte(true);
  }, [placer]);

  const fermer = useCallback(() => {
    setOuverte(false);
    setEpinglee(false);
  }, []);

  useEffect(() => {
    if (!ouverte) return;
    const ailleurs = (e: PointerEvent) => {
      if (!bouton.current?.contains(e.target as Node)) fermer();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
    };
    window.addEventListener("pointerdown", ailleurs);
    window.addEventListener("keydown", touche);
    window.addEventListener("scroll", fermer, true);
    return () => {
      window.removeEventListener("pointerdown", ailleurs);
      window.removeEventListener("keydown", touche);
      window.removeEventListener("scroll", fermer, true);
    };
  }, [ouverte, fermer]);

  return (
    <span className="relative inline-flex shrink-0 align-middle" data-tour="aide">
      <button
        ref={bouton}
        type="button"
        aria-label={texte}
        aria-describedby={ouverte ? id : undefined}
        aria-expanded={ouverte}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") ouvrir();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && !epinglee) setOuverte(false);
        }}
        onFocus={ouvrir}
        onBlur={() => {
          if (!epinglee) setOuverte(false);
        }}
        onClick={(e) => {
          // Dans un libellé ou un lien, le clic ne doit pas cocher la case
          // ni suivre le lien : il ouvre l'aide, c'est tout.
          e.preventDefault();
          e.stopPropagation();
          if (epinglee) {
            fermer();
          } else {
            ouvrir();
            setEpinglee(true);
          }
        }}
        className="inline-flex cursor-help rounded text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle size={taille} aria-hidden />
      </button>
      {ouverte && position ? (
        <span
          id={id}
          role="tooltip"
          style={{
            top: position.top,
            left: position.left,
            width: "max-content",
            maxWidth: position.largeur,
            transform: position.dessous ? undefined : "translateY(-100%)",
          }}
          className="pointer-events-none fixed z-[60] rounded-lg border border-border bg-card px-3 py-2 text-left text-xs font-normal leading-relaxed text-foreground shadow-lg"
        >
          {texte}
        </span>
      ) : null}
    </span>
  );
}
