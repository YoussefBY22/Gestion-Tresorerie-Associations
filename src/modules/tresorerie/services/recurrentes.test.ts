import { describe, expect, it } from "vitest";
import { propositionsRecurrentes, type FluxRecurrent } from "./recurrentes";

const loyer = (date: string, montant = 450): FluxRecurrent => ({
  tiers: "SCI Les Jasmins",
  categorie: "Loyer du local",
  montant,
  type: "DECAISSEMENT",
  date,
  compte: "BANQUE",
  modePaiement: "VIREMENT",
});

describe("propositionsRecurrentes", () => {
  it("propose une opération présente les deux mois précédents", () => {
    const p = propositionsRecurrentes([loyer("2026-10-05"), loyer("2026-11-05")], "2026-12-23");
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ tiers: "SCI Les Jasmins", montant: 450, date: "2026-12-05" });
  });

  it("ne propose rien si elle est déjà saisie ce mois-ci", () => {
    expect(propositionsRecurrentes([loyer("2026-10-05"), loyer("2026-11-05"), loyer("2026-12-04")], "2026-12-23")).toEqual([]);
  });

  it("ignore un montant qui change ou un mois manquant", () => {
    expect(propositionsRecurrentes([loyer("2026-10-05", 400), loyer("2026-11-05", 450)], "2026-12-23")).toEqual([]);
    expect(propositionsRecurrentes([loyer("2026-09-05"), loyer("2026-11-05")], "2026-12-23")).toEqual([]);
  });

  it("passe d'une année à l'autre", () => {
    expect(propositionsRecurrentes([loyer("2026-11-05"), loyer("2026-12-05")], "2027-01-10")[0]?.date).toBe("2027-01-05");
  });
});
