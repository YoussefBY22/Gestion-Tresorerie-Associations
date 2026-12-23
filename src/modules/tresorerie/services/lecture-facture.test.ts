import { describe, expect, it } from "vitest";
import { analyserFacture, lireDate, lireMatricule, lireMontant, montantEnLettres } from "./lecture-facture";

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

describe("facture réelle photographiée (titres-cadeaux, texte d'OCR)", () => {
  // Texte tel que l'OCR le rend sur une photo de facture de titres-cadeaux :
  // virgule perdue sur le net à payer, « DIX » lu « OIX », « TVA/ » collé.
  const texte = `Factui
Care NE C26/022846 \\
Code chien 2205
Référence 0 ter
PASS CADEAU 235 40,000 1
Contre valeur de l'émission("I. 2350,000
Prestation de service. 117,800
Total prestation de service 117,500
TVAVPrestation de service 195 22,325 |
Prestation de service TTC... cocega 139,825 |
Timbre facal 1,000
Net à payer..............- 2490825 DT
Arrêtée la présente facture à la somme de:
DEUX MILLE QUATRE CENT QUATRE VINGT OIX DINARS HUIT CENT VINGT CINQ MILLIMES`;

  it("lit le total en lettres", () => {
    expect(montantEnLettres(texte)).toBe(2490.825);
    expect(montantEnLettres("à la somme de : mille deux cent trente quatre dinars")).toBe(1234);
    expect(montantEnLettres("à la somme de : soixante-dix-sept dinars cinq cents millimes")).toBe(77.5);
  });

  it("recoupe le net à payer, garde la TVA lue et déduit le HT", () => {
    const f = analyserFacture(texte);
    expect(f.totalTTC).toBe(2490.825);
    expect(f.tva).toBe(22.325);
    expect(f.timbreFiscal).toBe(1);
    expect(f.montantHT).toBe(2467.5);
    expect(f.reference).toBe("C26/022846");
  });

  it("ne propose pas un fournisseur illisible", () => {
    expect(analyserFacture("Focsrste_cmamns\nFacture N° 12").fournisseur).toBeUndefined();
  });

  it("lit une date en toutes lettres", () => {
    expect(analyserFacture("Tunis, le 6 janvier 2026").date).toBe("2026-01-06");
  });
});

describe("fournisseur déjà connu", () => {
  it("reconnaît un fournisseur du registre malgré une faute d'OCR", () => {
    const texte = "Factui\nPLUXEE TUNISTE SA\nFacture N° C26/022946\nNet à payer 2 490,825 DT";
    expect(analyserFacture(texte, ["Pluxee Tunisie", "Imprimerie Ennour"]).fournisseur).toBe("Pluxee Tunisie");
  });

  it("garde l'en-tête quand aucun fournisseur connu ne correspond", () => {
    expect(analyserFacture("STE ALPHA SARL\nFacture N° 12", ["Pluxee Tunisie"]).fournisseur).toBe("STE ALPHA SARL");
  });
});
