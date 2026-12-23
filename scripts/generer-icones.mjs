// Génère les icônes de l'application installable (PWA) à partir de la marque.
// Usage : node scripts/generer-icones.mjs — relancer si la marque change.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const fond = "#1b2331";
const trait = "#ffffff";
const marque = (marge) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <rect width="48" height="48" rx="${marge ? 0 : 11}" fill="${fond}"/>
  <g transform="translate(${24 - 24 * (1 - marge * 2)} ${24 - 24 * (1 - marge * 2)}) scale(${1 - marge * 2})">
    <rect x="4" y="11" width="40" height="30" rx="6" fill="${trait}" fill-opacity="0.12"/>
    <path d="M8 17a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill="none" stroke="${trait}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M8 23h12a4 4 0 0 0 8 0h12" fill="none" stroke="${trait}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="24" cy="23" r="1.6" fill="${trait}"/>
  </g>
</svg>`;

mkdirSync("public/icones", { recursive: true });
for (const [nom, taille, marge] of [
  ["icone-192.png", 192, 0.12],
  ["icone-512.png", 512, 0.12],
  ["icone-masquable-512.png", 512, 0.2],
  ["apple-touch-icon.png", 180, 0.12],
]) {
  await sharp(Buffer.from(marque(marge))).resize(taille, taille).png().toFile(`public/icones/${nom}`);
  console.log("✓", nom);
}
