import { describe, expect, it } from "vitest";
import { etapesPour, etapesPresentes, placerBulle } from "./tutoriel";

describe("visite guidée", () => {
  it("précise le texte d'un repère selon la page", () => {
    const budget = etapesPour("/tresorerie/budget").find((e) => e.cible === "actions-page");
    expect(budget?.titre).toBe("Exporter en PDF");
    const autre = etapesPour("/page-inconnue").find((e) => e.cible === "actions-page");
    expect(autre?.titre).toBe("Les actions");
  });

  it("saute les repères absents de la page", () => {
    const presentes = etapesPresentes(etapesPour("/"), (c) => c === "titre-page" || c === "recherche");
    expect(presentes.map((e) => e.cible)).toEqual(["titre-page", "recherche"]);
  });
});

describe("placerBulle", () => {
  const vue = { largeur: 1440, hauteur: 900 };
  const bulle = { largeur: 320, hauteur: 170 };
  const rect = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width });

  it("sous l'élément quand la place suffit", () => {
    const p = placerBulle(rect(100, 400, 200, 40), bulle, vue);
    expect(p.cote).toBe("dessous");
    expect(p.top).toBe(158);
  });

  it("au-dessus d'un élément en bas de l'écran", () => {
    const p = placerBulle(rect(800, 400, 200, 40), bulle, vue);
    expect(p.cote).toBe("dessus");
    expect(p.top).toBe(800 - 18 - 170);
  });

  it("à droite de la barre latérale, entière dans la fenêtre", () => {
    const p = placerBulle(rect(44, 8, 200, 820), bulle, vue);
    expect(p.cote).toBe("droite");
    expect(p.left).toBe(226);
    expect(p.top).toBeGreaterThanOrEqual(12);
    expect(p.top + bulle.hauteur).toBeLessThanOrEqual(vue.hauteur - 12);
  });

  it("par-dessus un élément pleine largeur trop haut, sans sortir de l'écran", () => {
    const p = placerBulle(rect(60, 0, 390, 800), { largeur: 366, hauteur: 170 }, { largeur: 390, hauteur: 844 });
    expect(p.cote).toBe("dedans");
    expect(p.top).toBe(844 - 170 - 12);
    expect(p.left).toBe(12);
  });
});
