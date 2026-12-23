import { describe, expect, it } from "vitest";
import { analyserFacture, lireDate, lireMatricule, lireMontant } from "./lecture-facture";

const FACTURE = `IMPRIMERIE DU LAC SARL
Rue du Lac Biwa, Les Berges du Lac 1053 Tunis
Matricule fiscal : 1234567 A / M / A / 000
Tél : 71 000 000

FACTURE N° F-2026/0147
Date : 15/11/2026
Client : Mon association

Affiches A3 couleur      200   0,600    120,000
Total HT                          120,000
TVA 19 %                           22,800
Timbre fiscal                       1,000
Net à payer                      143,800 DT`;

describe("lecture d'une facture", () => {
  it("lit les montants à la tunisienne", () => {
    expect(lireMontant("1 234,560")).toBe(1234.56);
    expect(lireMontant("1.234,560 DT")).toBe(1234.56);
    expect(lireMontant("143.800")).toBe(143.8);
    expect(lireMontant("12O,OOO")).toBe(120);
  });

  it("lit le matricule fiscal et la date", () => {
    expect(lireMatricule("MF 1234567A/M/A/000")).toBe("1234567A/M/A/000");
    expect(lireDate("le 5-3-26")).toBe("2026-03-05");
    expect(lireDate("32/13/2026")).toBeUndefined();
  });

  it("remplit les champs d'une facture complète", () => {
    expect(analyserFacture(FACTURE)).toEqual({
      fournisseur: "IMPRIMERIE DU LAC SARL",
      matriculeFiscal: "1234567A/M/A/000",
      reference: "F-2026/0147",
      date: "2026-11-15",
      montantHT: 120,
      tva: 22.8,
      tauxTVA: 19,
      timbreFiscal: 1,
      totalTTC: 143.8,
    });
  });

  it("déduit le taux de TVA quand il n'est pas écrit", () => {
    const r = analyserFacture("Total HT 100,000\nNet à payer 108,000");
    expect(r.tauxTVA).toBe(7);
  });

  it("ôte les traits parasites autour du nom (bord du papier)", () => {
    expect(analyserFacture("| IMPRIMERIE DU LAC SARL |\nFacture N° 12").fournisseur).toBe("IMPRIMERIE DU LAC SARL");
  });

  it("laisse vide ce qu'il ne reconnaît pas", () => {
    expect(analyserFacture("texte illisible").montantHT).toBeUndefined();
  });
});
