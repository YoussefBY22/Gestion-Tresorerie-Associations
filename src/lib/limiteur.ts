/**
 * Limiteur de tentatives en mémoire — contre la force brute.
 *
 * Une association installe l'application sur un seul serveur (ou un poste) :
 * un compteur en mémoire suffit, sans Redis ni service extérieur. Il se vide
 * au redémarrage, ce qui ne rouvre qu'une fenêtre de quelques essais.
 */
type Compteur = { essais: number; finFenetre: number };

const compteurs = new Map<string, Compteur>();

/**
 * Enregistre une tentative pour `cle` et dit si elle est encore permise :
 * au plus `max` tentatives par fenêtre de `fenetreMs`.
 */
export function tenter(
  cle: string,
  max: number,
  fenetreMs: number,
  maintenant = Date.now()
): { permis: boolean; attenteMs: number } {
  const c = compteurs.get(cle);
  if (!c || c.finFenetre <= maintenant) {
    compteurs.set(cle, { essais: 1, finFenetre: maintenant + fenetreMs });
    return { permis: true, attenteMs: 0 };
  }
  c.essais += 1;
  if (c.essais > max) return { permis: false, attenteMs: c.finFenetre - maintenant };
  return { permis: true, attenteMs: 0 };
}

/** Efface le compteur après une réussite. */
export function oublier(cle: string): void {
  compteurs.delete(cle);
}

/** Pour les tests. */
export function viderLimiteur(): void {
  compteurs.clear();
}
