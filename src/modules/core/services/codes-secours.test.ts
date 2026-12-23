import { describe, expect, it } from "vitest";
import { genererCode, genererCodes, normaliserCode } from "./codes-secours";

describe("codes de secours", () => {
  it("forme XXXX-XXXX sans caractère ambigu", () => {
    for (let i = 0; i < 50; i++) expect(genererCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });

  it("génère des codes distincts", () => {
    expect(new Set(genererCodes(10)).size).toBe(10);
  });

  it("normalise la saisie", () => {
    expect(normaliserCode(" abcd efgh ")).toBe("ABCDEFGH");
    expect(normaliserCode("ABCD-EFGH")).toBe("ABCDEFGH");
  });
});
