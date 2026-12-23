import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Règles d'interface que le code doit tenir.
 *
 * **Pas de boîte native.** `confirm()`, `alert()` et `prompt()` sont bloquées
 * par certains navigateurs intégrés : la suppression d'une opération n'y
 * faisait plus rien, sans un mot — un bouton qui semble cassé. Vingt-deux
 * appels ont été remplacés par `confirmer()` (`src/components/ui/confirmation.tsx`),
 * qui pose la question dans la page. Ce test empêche qu'un vingt-troisième
 * revienne.
 */

const RACINE = join(process.cwd(), "src");

function sources(dossier: string): string[] {
  const sortie: string[] = [];
  for (const entree of readdirSync(dossier)) {
    const chemin = join(dossier, entree);
    if (statSync(chemin).isDirectory()) sortie.push(...sources(chemin));
    else if (/\.tsx?$/.test(entree) && !/\.test\.tsx?$/.test(entree)) sortie.push(chemin);
  }
  return sortie;
}

/** Retire les commentaires, qui ont le droit de nommer ce qu'ils remplacent. */
function sansCommentaires(texte: string): string {
  return texte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("interface", () => {
  it("n'utilise aucune boîte native confirm, alert ou prompt", () => {
    const fautifs: string[] = [];
    for (const chemin of sources(RACINE)) {
      const code = sansCommentaires(readFileSync(chemin, "utf8"));
      // `confirmer(` ne correspond pas : après « confirm » vient un « e ».
      const m = code.match(/\b(?:window\.)?(confirm|alert|prompt)\s*\(/g);
      if (m) fautifs.push(`${relative(process.cwd(), chemin)} → ${m.join(", ")}`);
    }
    expect(
      fautifs,
      "Boîtes natives trouvées : utilisez confirmer() ou confirmerAvantEnvoi() " +
        "de src/components/ui/confirmation.tsx.\n" + fautifs.join("\n")
    ).toEqual([]);
  });
});
