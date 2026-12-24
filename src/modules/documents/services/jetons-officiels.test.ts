import { describe, expect, it } from "vitest";
import { completerJetons, jetonsFacture, jetonsRecu, lignesPresentes, lireMontant, montantLisible, telephoneLisible } from "./jetons-officiels";

describe("jetons des modèles officiels", () => {
  it("n'imprime que les lignes renseignées", () => {
    expect(lignesPresentes([["CIN", "00000000"], ["E-mail", ""], ["Téléphone", undefined], ["", "Tunis"]])).toBe("CIN : 00000000\nTunis");
  });

  it("met en forme montants et téléphones pour l'impression", () => {
    expect(montantLisible(2381)).toBe("2 381,000");
    expect(montantLisible(1234567.5)).toBe("1 234 567,500");
    expect(telephoneLisible("+21670000000")).toBe("+216 70 000 000");
    expect(telephoneLisible("20123456")).toBe("20 123 456");
    expect(telephoneLisible("Présidente : 92")).toBe("Présidente : 92");
  });

  it("lit un montant mis en forme", () => {
    expect(lireMontant("2 381,000")).toBe(2381);
    expect(lireMontant("30,500 DT")).toBe(30.5);
    expect(lireMontant(12)).toBe(12);
    expect(lireMontant("illisible")).toBe(0);
  });

  it("ramène le reçu de cotisation aux jetons communs", () => {
    const j = jetonsRecu("RECU_COTISATION", {
      membre: "Sami Exemple",
      cin: "00000000",
      montant: 30,
      datePaiement: new Date(2026, 11, 24),
      mandat: "2026-2027",
    });
    expect(j).toMatchObject({
      titreRecu: "Reçu de cotisation",
      payeur: "Sami Exemple",
      cotisant: "Sami Exemple",
      identitePayeur: "CIN : 00000000",
      objetRecu: "Cotisation annuelle 2026-2027",
      date: "24/12/2026",
      montantChiffres: "30,000 DT",
      montantLettres: "Trente dinars.",
      modePaiement: "Espèces",
      qualiteEmetteur: "Trésorier",
    });
    expect(j.lignes).toEqual([{ designation: "Cotisation annuelle 2026-2027", quantite: 1, total: "30,000 DT" }]);
  });

  it("ramène un reçu d'encaissement (tiers, objet) aux mêmes jetons", () => {
    const j = jetonsRecu("RECU_DON", { tiers: "Fondation Exemple", montant: 150.5, objet: "Don", date: "01/12/2026" });
    expect(j).toMatchObject({ titreRecu: "Reçu de don", payeur: "Fondation Exemple", identitePayeur: "", montantLettres: "Cent cinquante dinars et cinq cents millimes." });
  });

  it("met le net à payer d'une facture en lettres et le client sans ligne vide", () => {
    expect(jetonsFacture({ netAPayer: "2381,000", adresseClient: "Tunis", matriculeClient: "" })).toEqual({
      identiteClient: "Tunis",
      netAPayer: "2 381,000",
      montantLettres: "Deux mille trois cent quatre-vingt-un dinars.",
    });
  });

  it("garde les champs de la pièce et complète l'identité", () => {
    const j = completerJetons(
      "RECU_COTISATION",
      { membre: "Sami Exemple", montant: 30, qualiteEmetteur: "" },
      { emetteurJE: "Mon association", adresseJE: "Tunis", matriculeFiscal: "1234567A/A/M/000", banque: "Banque Exemple", compteBancaire: "" }
    );
    expect(j).toMatchObject({
      emetteurJE: "Mon association",
      coordonneesJE: "Tunis\nMF : 1234567A/A/M/000",
      banqueJE: "Banque : Banque Exemple",
      membre: "Sami Exemple",
      // Un champ vide de la pièce n'écrase pas la valeur calculée.
      qualiteEmetteur: "Trésorier",
    });
  });
});
