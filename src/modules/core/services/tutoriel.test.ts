import { describe, expect, it } from "vitest";
import { etapesPour, etapesPresentes } from "./tutoriel";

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
