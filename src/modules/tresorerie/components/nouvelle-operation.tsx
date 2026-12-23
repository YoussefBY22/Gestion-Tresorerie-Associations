"use client";

import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { FormulaireFlux } from "@/modules/tresorerie/components/formulaire-flux";

/**
 * Bouton « Nouvelle opération » et son panneau de saisie.
 *
 * L'adresse `#saisir` ouvre le panneau directement : c'est là que mène le
 * bouton principal du tableau de bord.
 */
export function NouvelleOperation({
  categories,
  typesFlux,
  modesPaiement,
}: {
  categories: string[];
  typesFlux: readonly string[];
  modesPaiement: readonly string[];
}) {
  return (
    <BoutonPanneau libelle="Nouvelle opération" ancre="saisir">
      <FormulaireFlux categories={categories} typesFlux={typesFlux} modesPaiement={modesPaiement} />
    </BoutonPanneau>
  );
}
