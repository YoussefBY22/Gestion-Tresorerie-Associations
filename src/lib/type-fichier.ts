/**
 * Type réel d'un fichier, lu dans ses premiers octets — logique pure, testée.
 *
 * Le type MIME envoyé par le navigateur (`File.type`) est déclaratif : un
 * fichier HTML ou SVG renommé passerait pour un PDF ou une image, et serait
 * resservi tel quel à l'ouverture. On se fie à la signature du contenu.
 */
export type TypeReel = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

export function typeReel(octets: Uint8Array): TypeReel | null {
  const egal = (attendu: number[], decalage = 0) =>
    attendu.every((o, i) => octets[decalage + i] === o);

  if (egal([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (egal([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (egal([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (egal([0x52, 0x49, 0x46, 0x46]) && egal([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export function estUnPdf(octets: Uint8Array): boolean {
  return typeReel(octets) === "application/pdf";
}

export function estUneImage(octets: Uint8Array): boolean {
  const t = typeReel(octets);
  return t !== null && t.startsWith("image/");
}
