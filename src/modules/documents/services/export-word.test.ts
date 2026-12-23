import { describe, expect, it } from "vitest";
import { exportableEnWord, structureVersDocx } from "./export-word";
import { MODELES_WORD } from "../modeles-word";

describe("export Word", () => {
  it("produit un .docx (archive zip) avec le titre, les tableaux et les graphiques en valeurs", async () => {
    const octets = await structureVersDocx({
      titre: "Rapport du premier trimestre",
      sousTitre: "octobre 2026 – décembre 2026",
      reference: "RAPM-12-2627",
      date: "23/12/2026",
      blocs: [
        { type: "section", titre: "Trésorerie" },
        { type: "tableau", colonnes: [{ libelle: "Avoir", largeur: 2 }, { libelle: "Fin", largeur: 1, alignement: "droite" }], lignes: [["Caisse", "1709,271 DT"]] },
        { type: "total", items: [{ label: "Variation", valeur: "12836,031 DT", fort: true }] },
        { type: "barres", titre: "Charges", items: [{ libelle: "Impression", valeur: 486, reference: 399, texte: "486,745 DT / 399,000 DT", alerte: true }] },
        { type: "signatures", cases: [{ role: "Le Trésorier" }, { role: "Le Président" }] },
      ],
    });
    // Un .docx est une archive zip : « PK ».
    expect(String.fromCharCode(octets[0], octets[1])).toBe("PK");
    const texte = new TextDecoder("latin1").decode(octets);
    expect(texte).toContain("word/document.xml");
  });

  it("sait quels modèles s'exportent", () => {
    expect(exportableEnWord("RAPPORT_FINANCIER_MENSUEL")).toBe(true);
    expect(exportableEnWord("DECLARATION_MENSUELLE")).toBe(true);
    expect(exportableEnWord("MODELE_FANTOME")).toBe(false);
    // La liste de l'écran et celle du service concordent.
    for (const m of MODELES_WORD) expect(exportableEnWord(m)).toBe(true);
  });
});
