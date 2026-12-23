import { describe, expect, it } from "vitest";
import {
  appliquer,
  filtreDocument,
  homographie,
  redresser,
  tailleRedressee,
  type Pixels,
} from "./redressement";

const pixels = (w: number, h: number, couleur: (x: number, y: number) => number): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = couleur(x, y);
      data.set([v, v, v, 255], (y * w + x) * 4);
    }
  return { data, width: w, height: h };
};

describe("homographie", () => {
  it("envoie chaque coin sur son correspondant", () => {
    const de = [
      { x: 10, y: 5 },
      { x: 90, y: 12 },
      { x: 95, y: 80 },
      { x: 4, y: 70 },
    ];
    const vers = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 140 },
      { x: 0, y: 140 },
    ];
    const h = homographie(de, vers);
    de.forEach((p, i) => {
      const q = appliquer(h, p);
      expect(q.x).toBeCloseTo(vers[i].x, 6);
      expect(q.y).toBeCloseTo(vers[i].y, 6);
    });
  });

  it("refuse des coins alignés", () => {
    const alignes = [0, 1, 2, 3].map((i) => ({ x: i, y: i }));
    expect(() => homographie(alignes, alignes)).toThrow();
  });
});

describe("redresser", () => {
  it("recadre exactement un rectangle déjà droit", () => {
    // Moitié gauche noire, moitié droite blanche, sur 20×10.
    const src = pixels(20, 10, (x) => (x < 10 ? 0 : 255));
    const coins = [
      { x: 0, y: 0 },
      { x: 19, y: 0 },
      { x: 19, y: 9 },
      { x: 0, y: 9 },
    ];
    expect(tailleRedressee(coins)).toEqual({ largeur: 19, hauteur: 9 });
    const out = redresser(src, coins, 20, 10);
    expect(out.data[(5 * 20 + 2) * 4]).toBe(0);
    expect(out.data[(5 * 20 + 17) * 4]).toBe(255);
  });
});

describe("filtreDocument", () => {
  it("blanchit le papier gris et garde l'encre noire", () => {
    // Papier gris clair (200) avec un trait sombre (40).
    const src = pixels(30, 30, (x) => (x === 15 ? 40 : 200));
    const out = filtreDocument(src);
    expect(out.data[(10 * 30 + 3) * 4]).toBe(255);
    expect(out.data[(10 * 30 + 15) * 4]).toBeLessThan(30);
  });
});

describe("filtreDocument — ombre", () => {
  it("efface un dégradé d'éclairage sur le papier", () => {
    // Lampe d'un côté : le papier passe de 220 à 140 sur toute la largeur
    // d'une page (800 px), encre à 1/3 du fond.
    const src = pixels(800, 60, (x, y) => {
      const papier = 220 - x / 10;
      return y === 30 ? papier / 3 : papier;
    });
    const out = filtreDocument(src);
    expect(out.data[(10 * 800 + 5) * 4]).toBe(255);
    expect(out.data[(10 * 800 + 795) * 4]).toBeGreaterThan(235);
    expect(out.data[(30 * 800 + 790) * 4]).toBeLessThan(90);
  });
});

describe("filtreDocument — aplat d'encre", () => {
  it("garde noir un grand bandeau plein", () => {
    // Papier blanc avec un bandeau noir de 90 px de haut.
    const src = pixels(300, 300, (_x, y) => (y >= 40 && y < 130 ? 20 : 230));
    const out = filtreDocument(src);
    expect(out.data[(85 * 300 + 150) * 4]).toBeLessThan(40);
    expect(out.data[(200 * 300 + 150) * 4]).toBe(255);
  });
});
