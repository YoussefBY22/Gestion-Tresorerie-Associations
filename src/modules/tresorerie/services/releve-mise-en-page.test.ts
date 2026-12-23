import { describe, expect, it } from "vitest";
import { lireMontantReleve, lireReleveMisEnPage, type Mot } from "./releve-mise-en-page";

/** Une ligne de mots : [x, texte] à la hauteur y (6 unités par caractère). */
const ligne = (y: number, mots: [number, string][]): Mot[] =>
  mots.map(([x, texte]) => ({ texte, x, y, l: texte.length * 6, h: 10 }));

describe("lireMontantReleve", () => {
  it("lit les écritures tunisiennes", () => {
    expect(lireMontantReleve("2.361,625")).toBe(2361.625);
    expect(lireMontantReleve("5529,940")).toBe(5529.94);
    expect(lireMontantReleve("0,380")).toBe(0.38);
    expect(lireMontantReleve("133.240,872")).toBe(133240.872);
    expect(lireMontantReleve("10.000,000")).toBe(10000);
    expect(lireMontantReleve("30/04/2021")).toBeNull();
    expect(lireMontantReleve("09147015")).toBeNull();
  });
});

describe("relevé STB (dates complètes, milliers séparés par une espace)", () => {
  const page = [
    ...ligne(80, [[20, "Nous"], [60, "avons"], [100, "l'honneur"], [300, "au"], [320, ":"], [335, "31/05/2021"]]),
    ...ligne(100, [[60, "DATE"], [230, "LIBELLE"], [405, "VALEUR"], [515, "DEBIT"], [630, "CREDIT"]]),
    ...ligne(115, [[250, "ANCIEN"], [292, "SOLDE"], [325, "AU"], [400, "30/04/2021"], [620, "6"], [628, "334,764"]]),
    ...ligne(130, [[30, "03/05/2021"], [130, "SOUSCRIPTION"], [210, "PLACEMENT"], [270, "ENDINARS"], [400, "30/04/2021"], [505, "5"], [513, "529,940"]]),
    ...ligne(145, [[30, "05/05/2021"], [130, "VIREMENT"], [185, "RECU"], [215, "PHARMACIE"], [275, "CENTRALE"], [400, "05/05/2021"], [625, "1"], [633, "229,190"]]),
    ...ligne(160, [[30, "05/05/2021"], [130, "COMMISSION"], [200, "VIREMENT"], [255, "RECUEN"], [300, "DINA"], [400, "04/05/2021"], [520, "0,595"]]),
    ...ligne(200, [[20, "Prière"], [60, "aviser"], [360, "Solde"], [395, "à"], [405, "nouveau"], [620, "2"], [628, "033,419"]]),
  ];

  it("contrôle la lecture : solde initial + opérations = solde final", () => {
    const r = lireReleveMisEnPage([page]);
    expect(r.soldeInitial).toBe(6334.764);
    expect(r.soldeFinal).toBe(2033.419);
    expect(r.ecart).toBe(0);
  });

  it("signale un écart quand un montant est mal lu", () => {
    const flou = page.map((m) => (m.texte === "0,595" ? { ...m, texte: "0,895" } : m));
    expect(lireReleveMisEnPage([flou]).ecart).toBe(-0.3);
  });

  it("retrouve les trois opérations, débit en négatif", () => {
    const r = lireReleveMisEnPage([page]);
    expect(r.enTete).toBe(true);
    expect(r.fin).toBe("2021-05-31");
    expect(r.lignes).toEqual([
      { date: "2021-05-03", libelle: "SOUSCRIPTION PLACEMENT ENDINARS", montant: -5529.94 },
      { date: "2021-05-05", libelle: "VIREMENT RECU PHARMACIE CENTRALE", montant: 1229.19 },
      { date: "2021-05-05", libelle: "COMMISSION VIREMENT RECUEN DINA", montant: -0.595 },
    ]);
  });
});

describe("relevé BIAT (« 01 02 » sans année, année lue dans l'en-tête)", () => {
  const page = [
    ...ligne(60, [[40, "28"], [55, "10"], [70, "01361"], [105, "6"], [150, "29"], [165, "02"], [180, "2024"], [240, "1"]]),
    ...ligne(100, [[30, "Date"], [150, "Libellé"], [195, "/"], [205, "opération"], [310, "Date"], [338, "de"], [352, "valeur"], [470, "Débit"], [585, "Crédit"]]),
    ...ligne(115, [[100, "SOLDE"], [140, "AU"], [158, "31"], [173, "01"], [188, "2024"], [580, "25.965,940"]]),
    ...ligne(130, [[30, "01"], [48, "02"], [100, "PRINCIPAL"], [160, "CREDIT"], [205, "09147015"], [310, "01022024"], [460, "2.361,625"]]),
    ...ligne(145, [[30, "01"], [48, "02"], [100, "PRELEVEMENT"], [175, "BANCAIRE"], [230, "27762154"], [310, "31012024"], [480, "2,975"]]),
    ...ligne(160, [[30, "05"], [48, "02"], [100, "VIREMENT"], [150, "TN"], [168, "MEME"], [198, "BQ"], [215, "41914208"], [310, "05022024"], [570, "133.240,872"]]),
  ];

  it("date chaque opération dans la période du relevé", () => {
    const r = lireReleveMisEnPage([page]);
    expect(r.fin).toBe("2024-02-29");
    expect(r.lignes).toEqual([
      { date: "2024-02-01", libelle: "PRINCIPAL CREDIT 09147015", montant: -2361.625 },
      { date: "2024-02-01", libelle: "PRELEVEMENT BANCAIRE 27762154", montant: -2.975 },
      { date: "2024-02-05", libelle: "VIREMENT TN MEME BQ 41914208", montant: 133240.872 },
    ]);
  });

  it("un relevé de janvier lu en février garde l'année de janvier", () => {
    const decembre = [
      ...ligne(60, [[150, "15"], [165, "01"], [180, "2025"]]),
      ...ligne(100, [[30, "Date"], [150, "Libellé"], [470, "Débit"], [585, "Crédit"]]),
      ...ligne(130, [[30, "30"], [48, "12"], [100, "FRAIS"], [460, "18,500"]]),
    ];
    expect(lireReleveMisEnPage([decembre]).lignes[0].date).toBe("2024-12-30");
  });
});

describe("relevé Amen Bank (code d'opération avant la date)", () => {
  const page = [
    ...ligne(60, [[400, "DU"], [420, "01/06/2025"], [490, "au"], [510, "31/07/2025"]]),
    ...ligne(100, [[60, "DATE"], [200, "LIBELLÉ/RÉFÉRENCE"], [380, "VALEUR"], [480, "DÉBIT"], [600, "CRÉDIT"]]),
    ...ligne(115, [[120, "Solde"], [150, "au"], [170, "31/06/2025"], [610, "660,426"]]),
    ...ligne(130, [[20, "60"], [45, "02/06/2025"], [120, "VERSEMENT"], [180, "04420250602VER2871"], [380, "03/06/2025"], [610, "200,000"]]),
    ...ligne(145, [[20, "82"], [45, "04/06/2025"], [120, "RETRAIT"], [170, "ESPECES"], [380, "04/06/2025"], [490, "100,000"]]),
    ...ligne(160, [[20, "53"], [45, "26/06/2025"], [120, "TVA/COMM/AUT"], [200, "REF:133"], [380, "27/06/2025"], [500, "2,375"]]),
    ...ligne(175, [[20, "62"], [45, "26/06/2025"], [120, "VIREMENT"], [170, "03320250620VIR2978"], [380, "27/06/2025"], [615, "1"], [623, "282,441"]]),
    ...ligne(200, [[350, "TOTAUX"], [480, "2"], [488, "785,510"], [600, "2"], [608, "864,882"]]),
  ];

  it("ignore le code, le solde et les totaux", () => {
    const r = lireReleveMisEnPage([page]);
    expect(r.lignes).toEqual([
      { date: "2025-06-02", libelle: "VERSEMENT 04420250602VER2871", montant: 200 },
      { date: "2025-06-04", libelle: "RETRAIT ESPECES", montant: -100 },
      { date: "2025-06-26", libelle: "TVA/COMM/AUT REF:133", montant: -2.375 },
      { date: "2025-06-26", libelle: "VIREMENT 03320250620VIR2978", montant: 1282.441 },
    ]);
  });
});

describe("sans en-tête Débit / Crédit", () => {
  it("le signale au lieu d'inventer des colonnes", () => {
    const r = lireReleveMisEnPage([ligne(10, [[10, "03/05/2021"], [100, "ACHAT"], [300, "12,000"]])]);
    expect(r.enTete).toBe(false);
    expect(r.lignes).toEqual([]);
  });
});
