"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * Panneau latéral — un formulaire qui s'ouvre par-dessus la page.
 *
 * Les formulaires de saisie vivaient dans une colonne fixe à droite de la
 * liste. Sur un écran de 1280 px, cette colonne poussait la page au-delà de
 * sa largeur (défilement horizontal) et réduisait la liste au tiers de
 * l'écran — pour un formulaire qu'on n'ouvre que de temps en temps.
 *
 * Le panneau s'ouvre à la demande, garde la liste visible derrière lui, et
 * se ferme avec Échap, la croix, ou un clic sur le fond.
 */
export function Panneau({
  ouvert,
  fermer,
  titre,
  children,
}: {
  ouvert: boolean;
  fermer: () => void;
  titre: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const echap = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    window.addEventListener("keydown", echap);
    // Le premier champ reçoit le curseur : on ouvre un formulaire pour écrire.
    const premier = ref.current?.querySelector<HTMLElement>(
      "input:not([type=hidden]), select, textarea"
    );
    premier?.focus();
    return () => window.removeEventListener("keydown", echap);
  }, [ouvert, fermer]);

  if (!ouvert) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div aria-hidden className="absolute inset-0 bg-black/30" onClick={fermer} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
          <h2 className="text-sm font-semibold">{titre}</h2>
          <button
            type="button"
            onClick={fermer}
            aria-label="Fermer"
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}
