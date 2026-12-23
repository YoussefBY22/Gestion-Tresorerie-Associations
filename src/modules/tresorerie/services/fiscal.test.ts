import { describe, expect, it } from "vitest";
import {
  SEUIL_RAS_GENERAL_DT,
  TIMBRE_FISCAL_DT,
  alertesDeclaration,
  calculerDeclaration,
  codeTVADuMatricule,
  netAPayerFacture,
  estSoumisRAS,
  libelleMois,
  moisPrecedent,
  montantRAS,
  tauxRAS,
  totaliserEmises,
  totaliserRecues,
  ttcDe,
  tvaDe,
} from "./fiscal";

describe("TVA et TTC", () => {
  it("calcule la TVA au millime", () => {
    expect(tvaDe(1000, 19)).toBe(190);
    expect(tvaDe(1423.5, 19)).toBe(270.465);
  });

  it("ajoute le timbre fiscal au TTC", () => {
    expect(ttcDe(1000, 19)).toBe(1191); // 1000 + 190 + 1
    expect(ttcDe(1000, 19, 0)).toBe(1190);
  });
});

describe("tauxRAS", () => {
  it("applique le taux du type de prestataire", () => {
    expect(tauxRAS("HONORAIRES_REEL", 500)).toBe(0.03);
    expect(tauxRAS("HONORAIRES_FORFAIT", 500)).toBe(0.1);
    expect(tauxRAS("LOYERS_IMMEUBLES", 800)).toBe(0.1);
  });

  it("applique un taux à seuil dès que le seuil est atteint (« égaux ou supérieurs »)", () => {
    expect(tauxRAS("MARCHE_15", 999.999)).toBe(0);
    expect(tauxRAS("MARCHE_15", 1000)).toBe(0.01); // égal au seuil : retenue due
    expect(tauxRAS("MARCHE_15", 1000.001)).toBe(0.01);
    expect(tauxRAS("MARCHE_35", 2000)).toBe(0.015);
  });

  it("retombe sur 0 plutôt que d'échouer sur un type inconnu", () => {
    expect(tauxRAS("TYPE_FANTOME", 5000)).toBe(0);
    expect(tauxRAS(null, 5000)).toBe(0);
    expect(tauxRAS(undefined, 5000)).toBe(0);
  });
});

describe("estSoumisRAS", () => {
  it("retient toute facture au-delà du seuil général", () => {
    expect(estSoumisRAS({ montantTTC: SEUIL_RAS_GENERAL_DT })).toBe(true);
    expect(estSoumisRAS({ montantTTC: 999 })).toBe(false);
  });

  it("retient un prestataire configuré même sous le seuil", () => {
    // Un honoraire de 200 DT reste soumis : c'est le type qui déclenche.
    expect(
      estSoumisRAS({ montantTTC: 200, typePrestataire: "HONORAIRES_REEL" })
    ).toBe(true);
  });
});

describe("montantRAS", () => {
  it("retranche le timbre fiscal de l'assiette", () => {
    // (501 − 1) × 3 % = 15. Le timbre n'est pas une contrepartie du service,
    // il ne supporte pas la retenue.
    expect(montantRAS({ montantTTC: 501, typePrestataire: "HONORAIRES_REEL" })).toBe(15);
  });

  it("ne retient rien sous le seuil du type", () => {
    expect(montantRAS({ montantTTC: 900, typePrestataire: "MARCHE_15" })).toBe(0);
  });

  it("ne retient rien sur une facture ni typée ni au-dessus du seuil", () => {
    expect(montantRAS({ montantTTC: 500 })).toBe(0);
  });

  it("arrondit au millime", () => {
    const r = montantRAS({ montantTTC: 1234.567, typePrestataire: "MARCHE_35" });
    expect(r).toBe(Number(r.toFixed(3)));
  });
});

describe("totaux", () => {
  it("totalise les factures émises avec un timbre par facture", () => {
    const t = totaliserEmises([
      { montantHT: 1000, tauxTVA: 19 },
      { montantHT: 500, tauxTVA: 19 },
    ]);
    expect(t.totalHT).toBe(1500);
    expect(t.totalTVA).toBe(285);
    expect(t.totalTimbres).toBe(2 * TIMBRE_FISCAL_DT);
    expect(t.totalTTC).toBe(1787);
  });

  it("exclut de la déduction une TVA non récupérable", () => {
    const t = totaliserRecues([
      { montantHT: 1000, tauxTVA: 19, montantTTC: 1191 },
      {
        montantHT: 1000,
        tauxTVA: 19,
        montantTTC: 1191,
        tvaDeductible: false,
      },
    ]);
    // Les deux factures sont payées, mais une seule ouvre droit à déduction.
    expect(t.totalHT).toBe(2000);
    expect(t.totalTVA).toBe(190);
  });
});

describe("calculerDeclaration", () => {
  const emise = (ht: number) => ({ montantHT: ht, tauxTVA: 19 });
  const recue = (ht: number, extra = {}) => ({
    montantHT: ht,
    tauxTVA: 19,
    montantTTC: ttcDe(ht, 19),
    ...extra,
  });

  it("solde positif : TVA à payer", () => {
    const d = calculerDeclaration({
      facturesEmises: [emise(10000)],
      facturesRecues: [recue(1000)],
    });
    expect(d.soldeTVA).toBe(1900 - 190);
    expect(d.nature).toBe("A_PAYER");
    expect(d.tvaAPayer).toBe(1710);
    expect(d.tvaAReporter).toBe(0);
  });

  it("solde négatif : crédit à reporter, rien à payer au titre de la TVA", () => {
    const d = calculerDeclaration({
      facturesEmises: [emise(1000)],
      facturesRecues: [recue(5000)],
    });
    expect(d.nature).toBe("A_REPORTER");
    expect(d.tvaAPayer).toBe(0);
    expect(d.tvaAReporter).toBeLessThan(0);
  });

  it("impute le crédit du mois précédent", () => {
    // 1900 de TVA collectée, 500 de crédit reporté → 1400 à payer.
    const d = calculerDeclaration({
      facturesEmises: [emise(10000)],
      facturesRecues: [],
      reportPrecedent: -500,
    });
    expect(d.soldeApresReport).toBe(1400);
    expect(d.tvaAPayer).toBe(1400);
  });

  it("bascule en report quand le crédit dépasse la TVA du mois", () => {
    const d = calculerDeclaration({
      facturesEmises: [emise(1000)],
      facturesRecues: [],
      reportPrecedent: -500,
    });
    expect(d.nature).toBe("A_REPORTER");
    expect(d.tvaAReporter).toBe(-310); // 190 − 500
  });

  it("déduit la TVA sur agios bancaires", () => {
    const sans = calculerDeclaration({
      facturesEmises: [emise(1000)],
      facturesRecues: [],
    });
    const avec = calculerDeclaration({
      facturesEmises: [emise(1000)],
      facturesRecues: [],
      agios: [{ montantHT: 100 }],
    });
    expect(sans.soldeTVA - avec.soldeTVA).toBe(19);
  });

  it("qualifie de néant un solde exactement nul", () => {
    const d = calculerDeclaration({
      facturesEmises: [emise(1000)],
      facturesRecues: [],
      reportPrecedent: -190,
    });
    expect(d.nature).toBe("NEANT");
    expect(d.tvaAPayer).toBe(0);
    expect(d.tvaAReporter).toBe(0);
  });

  it("ajoute timbres et retenues au montant versé au Trésor", () => {
    // La retenue opérée sur le fournisseur est reversée par la JE : elle
    // s'ajoute au versement, elle ne le diminue pas.
    const d = calculerDeclaration({
      facturesEmises: [emise(10000)],
      facturesRecues: [recue(2000, { typePrestataire: "HONORAIRES_REEL" })],
    });
    const ras = montantRAS({
      montantTTC: ttcDe(2000, 19),
      typePrestataire: "HONORAIRES_REEL",
    });
    expect(d.recues.totalRAS).toBe(ras);
    expect(d.montantAPayer).toBe(
      Number((d.tvaAPayer + d.emises.totalTimbres + ras).toFixed(3))
    );
  });

  it("produit une déclaration néant sur un mois sans mouvement", () => {
    const d = calculerDeclaration({ facturesEmises: [], facturesRecues: [] });
    expect(d.nature).toBe("NEANT");
    expect(d.montantAPayer).toBe(0);
  });
});

describe("moisPrecedent", () => {
  it("recule d'un mois", () => {
    expect(moisPrecedent("2026-03")).toBe("2026-02");
  });

  it("passe l'année en janvier", () => {
    expect(moisPrecedent("2026-01")).toBe("2025-12");
  });

  it("refuse un mois illisible", () => {
    expect(() => moisPrecedent("mars")).toThrow();
  });
});

describe("libelleMois", () => {
  it("écrit le mois en toutes lettres", () => {
    expect(libelleMois("2026-02")).toBe("février 2026");
    expect(libelleMois("2026-12")).toBe("décembre 2026");
  });

  it("laisse passer une valeur inattendue sans planter", () => {
    expect(libelleMois("2026-13")).toBe("2026-13");
  });
});

describe("exercice de la formation CTJE (gestion financière des associations)", () => {
  // Mars : projet 1 000 HT, sponsoring 1 190 TTC, commissions 2,380 TTC,
  // équipements 2 000 HT (19 %), autres dépenses 1 500 TTC (13 %).
  const mars = calculerDeclaration({
    facturesEmises: [
      { montantHT: 1000, tauxTVA: 19 },
      { montantHT: 1000, tauxTVA: 19 }, // 1 190 TTC
    ],
    facturesRecues: [
      { montantHT: 2000, tauxTVA: 19, montantTTC: 2381 },
      { montantHT: 1327.434, tauxTVA: 13, montantTTC: 1500 }, // 1 500 / 1,13
    ],
    agios: [{ montantHT: 2, tauxTVA: 19 }], // 2,380 TTC
  });

  it("mars : TVA collectée 380, déductible 552,946, crédit de 172,946 à reporter", () => {
    expect(mars.emises.totalTVA).toBe(380);
    expect(mars.recues.totalTVA + mars.agios.totalTVA).toBe(552.946);
    expect(mars.nature).toBe("A_REPORTER");
    expect(mars.tvaAReporter).toBe(-172.946);
    expect(mars.tvaAPayer).toBe(0);
  });

  it("avril : projet 1 500 HT, le crédit s'impute, 112,054 de TVA à payer", () => {
    const avril = calculerDeclaration({
      facturesEmises: [{ montantHT: 1500, tauxTVA: 19 }],
      facturesRecues: [],
      reportPrecedent: mars.tvaAReporter,
    });
    expect(avril.soldeTVA).toBe(285);
    expect(avril.tvaAPayer).toBe(112.054);
    // + un timbre de 1 DT sur la facture émise
    expect(avril.montantAPayer).toBe(113.054);
  });

  it("signale les factures d'au moins 1 000 DT TTC sans type de prestataire", () => {
    expect(mars.alertes[0]).toMatch(/2 factures reçues d'au moins 1 000 DT TTC sans type/);
  });
});

describe("régime de TVA lu dans le matricule fiscal", () => {
  it("lit le code TVA, avec ou sans barres", () => {
    expect(codeTVADuMatricule("1234567X/A/M/000")).toBe("A");
    expect(codeTVADuMatricule("1234567ANM000")).toBe("N");
    expect(codeTVADuMatricule("1522365F/N/C/000")).toBe("N");
    expect(codeTVADuMatricule("1234567 K B P 000")).toBe("B");
    expect(codeTVADuMatricule("")).toBeNull();
    expect(codeTVADuMatricule("pas un matricule")).toBeNull();
  });

  it("non assujetti : aucune TVA déductible, la TVA facturée reste due", () => {
    const d = calculerDeclaration({
      facturesEmises: [{ montantHT: 100, tauxTVA: 19 }],
      facturesRecues: [{ montantHT: 500, tauxTVA: 19, montantTTC: 596 }],
      agios: [{ montantHT: 10 }],
      codeTVA: "N",
    });
    expect(d.recues.totalTVA).toBe(0);
    expect(d.agios.totalTVA).toBe(0);
    expect(d.tvaAPayer).toBe(19);
    expect(d.alertes.some((a) => /non assujettie/.test(a))).toBe(true);
  });

  it("assujetti partiel : rappelle le prorata", () => {
    expect(alertesDeclaration([], 0, "P")[0]).toMatch(/prorata/);
  });
});

describe("services d'une personne physique sans identifiant fiscal", () => {
  it("retient 15 % dès le premier dinar", () => {
    expect(tauxRAS("SERVICES_SANS_IDENTIFIANT", 200)).toBe(0.15);
  });
});

describe("assiette de la retenue", () => {
  it("ne retranche que le timbre réellement porté par la facture", () => {
    // Quittance de loyer de 450 DT sans timbre : 10 % de 450, pas de 449.
    expect(montantRAS({ montantTTC: 450, typePrestataire: "LOYERS_IMMEUBLES", timbreFiscal: 0 })).toBe(45);
    // Facture d'imprimerie de 1 500 TTC timbre compris, fournisseur à l'IS de 15 % : 1 % de 1 499.
    expect(montantRAS({ montantTTC: 1500, typePrestataire: "MARCHE_15", timbreFiscal: 1 })).toBe(14.99);
  });
});

describe("net à payer d'une facture émise", () => {
  it("TTC au millime, timbre compris (comme le PDF)", () => {
    expect(netAPayerFacture({ montantHT: 1000, tauxTVA: 19, timbreFiscal: 1 })).toBe(1191);
    expect(netAPayerFacture({ montantHT: 333.333, tauxTVA: 19, timbreFiscal: 1 })).toBe(397.666);
  });

  it("déduit les avoirs, et tombe à 0 quand la facture est entièrement créditée", () => {
    expect(netAPayerFacture({ montantHT: 2000, tauxTVA: 19, timbreFiscal: 1, avoirsHT: 1000 })).toBe(1191);
    expect(netAPayerFacture({ montantHT: 20001000, tauxTVA: 19, timbreFiscal: 1, avoirsHT: 20001000 })).toBe(0);
  });
});

describe("TVA lue sur une facture reçue (plusieurs taux, partie exonérée)", () => {
  it("prime sur HT × taux : titres-cadeaux exonérés + service à 19 %", () => {
    // 2 350 de titres (non soumis) + 117,500 de service : TVA 22,325, pas 468,825.
    const d = calculerDeclaration({
      facturesEmises: [],
      facturesRecues: [{ montantHT: 2467.5, tauxTVA: 19, montantTVA: 22.325, montantTTC: 2490.825 }],
    });
    expect(d.recues.totalTVA).toBe(22.325);
  });
});

describe("salaires, FOPROLOS et prorata", () => {
  it("ajoute les autres lignes au montant à verser", () => {
    const d = calculerDeclaration({
      facturesEmises: [{ montantHT: 1000, tauxTVA: 19 }],
      facturesRecues: [],
      autresLignes: [
        { libelle: "Retenue à la source sur salaires (IRPP)", montant: 120.5 },
        { libelle: "FOPROLOS (1 % des salaires bruts)", montant: 25 },
      ],
    });
    // TVA 190 + timbre 1 + salaires 145,500
    expect(d.totalAutres).toBe(145.5);
    expect(d.montantAPayer).toBe(336.5);
  });

  it("assujetti partiel : la TVA déductible est réduite au prorata saisi", () => {
    const d = calculerDeclaration({
      facturesEmises: [{ montantHT: 1000, tauxTVA: 19 }],
      facturesRecues: [{ montantHT: 500, tauxTVA: 19, montantTTC: 596 }],
      agios: [{ montantHT: 10 }],
      codeTVA: "P",
      prorata: 60,
    });
    expect(d.recues.totalTVA).toBe(57); // 95 × 60 %
    expect(d.agios.totalTVA).toBe(1.14); // 1,9 × 60 %
    expect(d.alertes.some((a) => /prorata/.test(a))).toBe(false);
  });
});
