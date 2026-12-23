import { randomInt } from "node:crypto";

/**
 * Codes de secours — logique pure, testée.
 *
 * Alphabet sans caractères ambigus (ni 0/O, ni 1/I/L) : le code se recopie
 * depuis un papier, souvent des mois plus tard.
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Un code « XXXX-XXXX » tiré au hasard cryptographique. */
export function genererCode(): string {
  let brut = "";
  for (let i = 0; i < 8; i++) brut += ALPHABET[randomInt(ALPHABET.length)];
  return `${brut.slice(0, 4)}-${brut.slice(4)}`;
}

export function genererCodes(nombre = 10): string[] {
  const codes = new Set<string>();
  while (codes.size < nombre) codes.add(genererCode());
  return [...codes];
}

/** Majuscules, sans espaces ni tirets : « abcd efgh » = « ABCD-EFGH ». */
export function normaliserCode(saisie: string): string {
  return saisie.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
