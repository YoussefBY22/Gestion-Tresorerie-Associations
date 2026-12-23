import { Onglets } from "@/components/ui/onglets";

/** Onglets de l'espace Documents : même barre que les autres sections. */
const ONGLETS_DOCUMENTS = [
  { href: "/documents", libelle: "Bibliothèque", exact: true },
  { href: "/documents/catalogue", libelle: "Catalogue des modèles" },
];

// L'onglet actif se déduit de l'adresse : plus besoin de le passer.
export function NavDocuments() {
  return <Onglets onglets={ONGLETS_DOCUMENTS} />;
}
