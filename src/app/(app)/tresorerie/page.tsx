import { redirect } from "next/navigation";

/**
 * L'ancien « Dashboard financier ».
 *
 * L'application avait deux tableaux de bord qui se recoupaient : celui-ci,
 * seul à connaître le vrai solde, et l'accueil. Ils n'en font plus qu'un —
 * la vue d'ensemble, à la racine. Cette adresse reste valable : les liens et
 * favoris qui y mènent arrivent au bon endroit.
 */
export default function AncienTableauDeBord() {
  redirect("/");
}
