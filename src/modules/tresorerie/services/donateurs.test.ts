import { describe, expect, it } from "vitest";
import { cinManquante, estOrganisation } from "./donateurs";

describe("donateurs", () => {
  it("reconnaît une personne morale à son nom", () => {
    for (const nom of ["Fondation Horizon", "Mairie de l'Ariana", "Association Méditerranée", "Imprimerie du Lac SARL", "Banque Exemple", "Municipalité de Tunis", "Société Alpha"]) {
      expect(estOrganisation(nom), nom).toBe(true);
    }
  });

  it("garde les personnes physiques", () => {
    for (const nom of ["Leila Mansour", "Karim Bouzid", "Salma Chaouch", "Sami Exemple"]) {
      expect(estOrganisation(nom), nom).toBe(false);
    }
  });

  it("ne réclame la CIN qu'aux personnes physiques, pour un don en numéraire", () => {
    expect(cinManquante({ nature: "NUMERAIRE", cin: "", donateur: "Leila Mansour" })).toBe(true);
    expect(cinManquante({ nature: "NUMERAIRE", cin: "", donateur: "Fondation Horizon" })).toBe(false);
    expect(cinManquante({ nature: "NATURE", cin: "", donateur: "Leila Mansour" })).toBe(false);
    expect(cinManquante({ nature: "NUMERAIRE", cin: "00000000", donateur: "Leila Mansour" })).toBe(false);
  });
});
