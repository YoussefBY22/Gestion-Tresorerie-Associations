import { describe, expect, it } from "vitest";
import { estUneImage, estUnPdf, typeReel } from "./type-fichier";

const octets = (s: string | number[]) =>
  typeof s === "string" ? new TextEncoder().encode(s) : new Uint8Array(s);

describe("typeReel", () => {
  it("reconnaît un PDF à sa signature", () => {
    expect(estUnPdf(octets("%PDF-1.7\n..."))).toBe(true);
  });

  it("refuse un HTML déguisé en PDF", () => {
    expect(estUnPdf(octets("<html><script>alert(1)</script>"))).toBe(false);
  });

  it("reconnaît PNG, JPEG et WebP, refuse un SVG", () => {
    expect(typeReel(octets([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(typeReel(octets([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(typeReel(octets("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(estUneImage(octets('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBe(false);
  });
});
