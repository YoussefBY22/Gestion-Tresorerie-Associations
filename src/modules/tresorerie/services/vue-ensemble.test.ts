import { describe, expect, it } from "vitest";
import {
  facturesAEncaisser,
  fluxParMois,
  serieSolde,
  variationDepuis,
} from "./vue-ensemble";
import { soldesParCompte, type FluxPourCaisse } from "./caisse";

const initiaux = { caisse: 100, banque: 900 };

function flux(
  type: "ENCAISSEMENT" | "DECAISSEMENT",
  montant: number,
  date: string,
  compte: "CAISSE" | "BANQUE" = "BANQUE"
): FluxPourCaisse {
  return { type, montant, date: new Date(date), compte, tiers: "", categorie: "" };
}

describe("serieSolde", () => {
  const debut = new Date("2026-07-01");
  const operations = [
    flux("ENCAISSEMENT", 500, "2026-07-03"),
    flux("DECAISSEMENT", 200, "2026-07-20", "CAISSE"),
  ];

  it("part du solde d'ouverture et finit sur le solde du jour", () => {
    const serie = serieSolde(initiaux, operations, [], debut, new Date("2026-07-31"));
    expect(serie[0].solde).toBe(1000);
    expect(serie[serie.length - 1].solde).toBe(1300);
  });

  it("donne au dernier point exactement le solde de la feuille de caisse", () => {
    // Le tableau de bord et la caisse doivent annoncer le même chiffre.
    const fin = new Date("2026-07-25");
    const serie = serieSolde(initiaux, operations, [], debut, fin);
    const caisse = soldesParCompte(initiaux, operations, [], new Date("2026-07-25T23:59:59.999"));
    expect(serie[serie.length - 1].solde).toBe(caisse.total);
  });

  it("compte une opération dans le solde du jour où elle a lieu", () => {
    const serie = serieSolde(initiaux, operations, [], debut, new Date("2026-07-03"), 1);
    expect(serie[serie.length - 1].solde).toBe(1500);
  });

  it("ne déplace pas le total avec un virement entre caisse et banque", () => {
    const serie = serieSolde(
      initiaux,
      [],
      [{ sens: "RETRAIT", montant: 300, date: new Date("2026-07-10") }],
      debut,
      new Date("2026-07-31")
    );
    expect(serie.every((p) => p.solde === 1000)).toBe(true);
  });

  it("rend une série vide si la fin précède le début", () => {
    expect(serieSolde(initiaux, [], [], debut, new Date("2026-06-01"))).toEqual([]);
  });
});

describe("fluxParMois", () => {
  it("garde les mois sans opération, à zéro", () => {
    const r = fluxParMois(
      [flux("ENCAISSEMENT", 100, "2026-07-05"), flux("DECAISSEMENT", 40, "2026-09-12")],
      new Date("2026-07-01"),
      new Date("2026-09-30")
    );
    expect(r.map((m) => m.mois)).toEqual(["2026-07", "2026-08", "2026-09"]);
    expect(r[1]).toEqual({ mois: "2026-08", entrees: 0, sorties: 0 });
    expect(r[2].sorties).toBe(40);
  });

  it("ignore les opérations hors de la fenêtre", () => {
    const r = fluxParMois(
      [flux("ENCAISSEMENT", 100, "2026-06-30")],
      new Date("2026-07-01"),
      new Date("2026-07-31")
    );
    expect(r).toEqual([{ mois: "2026-07", entrees: 0, sorties: 0 }]);
  });
});

describe("variationDepuis", () => {
  it("mesure l'écart entre la date de référence et aujourd'hui", () => {
    const serie = [
      { date: new Date("2026-11-30T23:59:59"), solde: 1000 },
      { date: new Date("2026-12-07T23:59:59"), solde: 1100 },
      { date: new Date("2026-12-14T23:59:59"), solde: 1250 },
    ];
    expect(variationDepuis(serie, new Date("2026-11-30"))).toEqual({
      valeur: 250,
      pourcentage: 25,
    });
  });

  it("ne donne pas de pourcentage sur une base nulle ou négative", () => {
    const serie = [
      { date: new Date("2026-11-30T23:59:59"), solde: -200 },
      { date: new Date("2026-12-14T23:59:59"), solde: 300 },
    ];
    expect(variationDepuis(serie, new Date("2026-11-30"))?.pourcentage).toBeNull();
  });

  it("ne compare rien sur un seul point", () => {
    expect(variationDepuis([{ date: new Date(), solde: 5 }], new Date())).toBeNull();
  });
});

describe("facturesAEncaisser", () => {
  const base = { montantHT: 1000, tauxTVA: 19, client: "Alpha" };
  const aujourdhui = new Date("2026-12-22");

  it("met les retards en tête, du plus ancien au plus récent", () => {
    const r = facturesAEncaisser(
      [
        { ...base, id: "a", numero: "F-1", statut: "EMISE", echeance: new Date("2027-01-10") },
        { ...base, id: "b", numero: "F-2", statut: "EMISE", echeance: new Date("2026-12-20") },
        { ...base, id: "c", numero: "F-3", statut: "EMISE", echeance: new Date("2026-11-30") },
      ],
      aujourdhui
    );
    expect(r.map((f) => f.numero)).toEqual(["F-3", "F-2", "F-1"]);
    expect(r[0].joursRetard).toBe(22);
    expect(r[2].joursRetard).toBe(0);
  });

  it("écarte les factures déjà encaissées", () => {
    const r = facturesAEncaisser(
      [{ ...base, id: "a", numero: "F-1", statut: "PAYEE", echeance: new Date("2026-12-01") }],
      aujourdhui
    );
    expect(r).toEqual([]);
  });

  it("donne le net à payer, timbre compris, comme l'écran Factures et le PDF", () => {
    const [f] = facturesAEncaisser(
      [{ ...base, id: "a", numero: "F-1", statut: "EMISE", echeance: new Date("2027-01-01") }],
      aujourdhui
    );
    expect(f.montantTTC).toBe(1191);
  });

  it("écarte une facture entièrement annulée par avoir", () => {
    const liste = facturesAEncaisser(
      [{ ...base, id: "a", numero: "F-1", statut: "EMISE", avoirsHT: 1000, echeance: new Date("2027-01-01") }],
      aujourdhui
    );
    expect(liste).toEqual([]);
  });
});
