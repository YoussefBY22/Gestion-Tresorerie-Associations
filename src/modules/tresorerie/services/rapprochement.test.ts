import { describe, expect, it } from "vitest";
import { lireReleveCsv, rapprocher, type OperationBanque } from "./rapprochement";

const CSV = `Relevé de compte n° 0123
Date opération;Libellé;Débit;Crédit;Solde
05/11/2026;VIR SCI LES JASMINS LOYER;450,000;;8 000,000
12/11/2026;"PRLV TUNISIE TELECOM";47,900;;7 952,100
15/11/2026;VIR RECU ALPHA CONSEIL;;1 190,000;9 142,100
28/11/2026;FRAIS TENUE DE COMPTE;18,500;;9 123,600
Solde au 30/11/2026;;;;9 123,600`;

describe("lireReleveCsv", () => {
  it("lit un relevé à la tunisienne (point-virgule, virgule décimale, débit et crédit)", () => {
    const r = lireReleveCsv(CSV);
    expect(r).toHaveLength(4);
    expect(r[0]).toEqual({ date: "2026-11-05", libelle: "VIR SCI LES JASMINS LOYER", montant: -450 });
    expect(r[2]).toEqual({ date: "2026-11-15", libelle: "VIR RECU ALPHA CONSEIL", montant: 1190 });
  });

  it("lit un montant signé dans une seule colonne", () => {
    const r = lireReleveCsv("date,libelle,montant\n2026-11-03,Cotisation,30.000\n2026-11-04,Achat,-12.5");
    expect(r.map((l) => l.montant)).toEqual([30, -12.5]);
  });
});

describe("rapprocher", () => {
  const ops: OperationBanque[] = [
    { id: "a", date: "2026-11-05", montant: 450, entree: false, tiers: "SCI Les Jasmins" },
    { id: "b", date: "2026-11-14", montant: 1190, entree: true, tiers: "Alpha Conseil" },
    { id: "c", date: "2026-11-20", montant: 75, entree: false, tiers: "Assurances" },
  ];

  it("rapproche par montant, sens et date proche", () => {
    const { rapproches, aSaisir, absentesDuReleve } = rapprocher(lireReleveCsv(CSV), ops);
    expect(rapproches.map((r) => r.operation.id)).toEqual(["a", "b"]);
    expect(aSaisir.map((l) => l.libelle)).toEqual(["PRLV TUNISIE TELECOM", "FRAIS TENUE DE COMPTE"]);
    expect(absentesDuReleve.map((o) => o.id)).toEqual(["c"]);
  });

  it("n'utilise jamais deux fois la même opération", () => {
    const r = rapprocher(
      [
        { date: "2026-11-05", libelle: "x", montant: -450 },
        { date: "2026-11-06", libelle: "y", montant: -450 },
      ],
      ops
    );
    expect(r.rapproches).toHaveLength(1);
    expect(r.aSaisir).toHaveLength(1);
  });
});
