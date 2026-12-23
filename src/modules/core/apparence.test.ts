import { describe, expect, it } from "vitest";
import {
  PALETTES,
  barreClaire,
  contraste,
  luminance,
  melanger,
  texteBarre,
  verifierPalette,
} from "./apparence";

describe("contraste", () => {
  it("donne 21 entre noir et blanc, 1 entre deux couleurs égales", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contraste("#2c4a7c", "#2c4a7c")).toBeCloseTo(1, 5);
    expect(luminance("#fff")).toBeCloseTo(1, 5);
  });

  it("mélange deux couleurs", () => {
    expect(melanger("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("barre latérale", () => {
  it("choisit un texte sombre sur une barre claire", () => {
    expect(barreClaire("#f4f5f7")).toBe(true);
    expect(texteBarre("#f4f5f7").fort).toBe("#111827");
    expect(texteBarre("#1b2331").fort).toBe("#ffffff");
  });
});

describe("verifierPalette", () => {
  it("accepte les cinq palettes proposées sans alerte bloquante", () => {
    for (const p of PALETTES) {
      expect(verifierPalette(p.primaire, p.secondaire).filter((a) => a.niveau === "attention"), p.nom).toEqual([]);
    }
  });

  it("signale une couleur principale trop claire", () => {
    expect(verifierPalette("#fde68a", "#1b2331").some((a) => a.niveau === "attention")).toBe(true);
  });

  it("signale une barre de teinte moyenne", () => {
    expect(verifierPalette("#2c4a7c", "#8a8a8a").some((a) => /Barre latérale/.test(a.message))).toBe(true);
  });

  it("signale deux couleurs trop proches", () => {
    expect(verifierPalette("#e5e7eb", "#f3f4f6").some((a) => /trop proches/.test(a.message))).toBe(true);
  });
});
