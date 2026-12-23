import type { MetadataRoute } from "next";

/**
 * Application installable (PWA) : « Ajouter à l'écran d'accueil » sur un
 * téléphone ouvre la Trésorerie en plein écran, comme une application, sans
 * passer par un magasin d'applications. Aucune page n'est mise en cache
 * hors ligne : ce sont des données financières, elles restent sur le serveur.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trésorerie",
    short_name: "Trésorerie",
    description: "Gestion complète de la trésorerie d'associations et clubs.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f5f7",
    theme_color: "#1b2331",
    lang: "fr",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-masquable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nouvelle opération", url: "/tresorerie/flux#saisir" },
      { name: "Factures", url: "/tresorerie/factures" },
    ],
  };
}
