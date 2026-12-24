import { NextResponse } from "next/server";
import { aPermission } from "@/lib/autorisation";
import { rendreCanevas } from "@/modules/documents/services/rendu-canevas";
import { CANEVAS_LIVRES, donneesExemple } from "@/modules/documents/services/modeles-livres";

/**
 * Aperçu d'un modèle officiel (facture, reçu), avec le jeu d'exemple et le
 * filigrane « Aperçu » : ce qui sort tant qu'aucune mise en page n'a été
 * composée pour la famille.
 */
export async function GET(_requete: Request, { params }: { params: Promise<{ famille: string }> }) {
  if (!(await aPermission("tresorerie", "lire"))) {
    return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  }
  const { famille } = await params;
  const fabrique = CANEVAS_LIVRES[famille];
  if (!fabrique) return NextResponse.json({ erreur: "Modèle inconnu." }, { status: 404 });

  const pdf = await rendreCanevas(fabrique(), {
    titre: "Aperçu — modèle officiel",
    donnees: donneesExemple(famille),
    filigrane: "Aperçu",
  });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="modele-officiel.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
