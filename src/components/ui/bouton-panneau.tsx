"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panneau } from "@/components/ui/panneau";

/**
 * Un bouton qui ouvre un formulaire dans le panneau latéral.
 *
 * Le même mécanisme sur toutes les pages qui créent quelque chose — une
 * opération, une facture — pour qu'ils s'ouvrent et se ferment de la même
 * façon partout.
 *
 * `ancre` permet de l'ouvrir depuis un lien (`/page#ancre`) : c'est ainsi que
 * le tableau de bord mène droit au formulaire.
 */
export function BoutonPanneau({
  libelle,
  titre,
  ancre,
  variante = "default",
  children,
}: {
  libelle: string;
  /** Titre du panneau ; par défaut, le libellé du bouton. */
  titre?: string;
  ancre?: string;
  variante?: "default" | "outline";
  children: React.ReactNode;
}) {
  const [ouvertManuel, setOuvertManuel] = useState(false);
  // L'ancre se lit comme un stockage extérieur : vide au rendu serveur,
  // réelle une fois hydraté — sans état recopié dans un effet.
  const hash = useSyncExternalStore(
    (rappel) => {
      window.addEventListener("hashchange", rappel);
      return () => window.removeEventListener("hashchange", rappel);
    },
    () => window.location.hash,
    () => ""
  );
  const ouvert = ouvertManuel || (ancre !== undefined && hash === `#${ancre}`);

  const fermer = useCallback(() => {
    setOuvertManuel(false);
    if (ancre && window.location.hash === `#${ancre}`) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
      // `replaceState` ne prévient personne. Ouvert par l'ancre, le panneau
      // ne dépend que d'elle : sans cet événement, React ne relirait jamais
      // l'adresse et le panneau resterait ouvert.
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  }, [ancre]);

  return (
    <>
      <Button size="sm" variant={variante} onClick={() => setOuvertManuel(true)}>
        {variante === "default" ? <Plus size={14} aria-hidden /> : null}
        {libelle}
      </Button>
      <Panneau ouvert={ouvert} fermer={fermer} titre={titre ?? libelle}>
        {children}
      </Panneau>
    </>
  );
}
