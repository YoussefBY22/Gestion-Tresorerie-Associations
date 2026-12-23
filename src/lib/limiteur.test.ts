import { beforeEach, describe, expect, it } from "vitest";
import { oublier, tenter, viderLimiteur } from "./limiteur";

describe("tenter", () => {
  beforeEach(() => viderLimiteur());

  it("bloque au-delà du maximum dans la fenêtre", () => {
    for (let i = 0; i < 5; i++) expect(tenter("a", 5, 60_000, 0).permis).toBe(true);
    const r = tenter("a", 5, 60_000, 1000);
    expect(r.permis).toBe(false);
    expect(r.attenteMs).toBe(59_000);
  });

  it("rouvre après la fenêtre et après une réussite", () => {
    for (let i = 0; i < 6; i++) tenter("b", 5, 1000, 0);
    expect(tenter("b", 5, 1000, 2000).permis).toBe(true);
    for (let i = 0; i < 6; i++) tenter("c", 5, 1000, 0);
    oublier("c");
    expect(tenter("c", 5, 1000, 10).permis).toBe(true);
  });
});
