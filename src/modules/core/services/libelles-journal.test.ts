import { describe, expect, it } from "vitest";
import { libelleAction, libelleEntite } from "./libelles-journal";

describe("libelleAction", () => {
  it("lit le verbe en fin de code", () => {
    expect(libelleAction("tresorerie.fournisseur.evaluer")).toBe("Évaluation");
    expect(libelleAction("corbeille.restaurer")).toBe("Restauration");
    expect(libelleAction("tresorerie.registre.client.maj")).toBe("Mise à jour");
  });

  it("lit le verbe en tête d'un segment composé", () => {
    expect(libelleAction("tresorerie.creerObligation")).toBe("Création");
    expect(libelleAction("tresorerie.encaisserFacture")).toBe("Encaissement");
    expect(libelleAction("tresorerie.supprimerFlux")).toBe("Suppression");
  });

  it("comprend les codes en majuscules", () => {
    expect(libelleAction("EMETTRE_DOCUMENT")).toBe("Émission");
  });

  it("se rabat sur des mots lisibles pour un verbe inconnu", () => {
    expect(libelleAction("tresorerie.fusionnerComptes")).toBe("Fusionner comptes");
  });
});

describe("libelleEntite", () => {
  it("traduit les modèles connus", () => {
    expect(libelleEntite("FluxTresorerie")).toBe("Opération");
    expect(libelleEntite("Mandat")).toBe("Exercice");
  });

  it("découpe un nom inconnu en mots", () => {
    expect(libelleEntite("JournalDeBord")).toBe("Journal de bord");
  });
});
