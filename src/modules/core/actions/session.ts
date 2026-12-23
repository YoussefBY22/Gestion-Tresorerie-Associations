"use server";

import { signOut } from "@/auth";

/**
 * Déconnexion.
 *
 * En action serveur à part, et non en action inline : elle est appelée par
 * la barre latérale, qui est un composant client — un composant client ne
 * peut pas déclarer d'action serveur, seulement en importer une.
 *
 * Pas de garde de permission : elle n'agit que sur la session de celui qui
 * l'appelle, et se déconnecter doit rester possible même avec un compte qui
 * n'a plus aucun droit.
 */
export async function seDeconnecter() {
  await signOut({ redirectTo: "/login" });
}
