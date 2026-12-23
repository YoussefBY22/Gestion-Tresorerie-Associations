// Copie dans public/ocr les fichiers de lecture de documents (tesseract.js) :
// le travailleur, le moteur WebAssembly et les données de langue française.
// L'application les sert elle-même : aucune requête vers un CDN, aucune API
// extérieure. Lancé à chaque `npm install` (postinstall).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dest = "public/ocr";
mkdirSync(dest, { recursive: true });
const copier = (src, nom) => {
  if (!existsSync(src)) return console.warn("ocr : introuvable", src);
  copyFileSync(src, join(dest, nom));
};
copier("node_modules/tesseract.js/dist/worker.min.js", "worker.min.js");
for (const f of readdirSync("node_modules/tesseract.js-core").filter((f) => f.endsWith("-lstm.wasm.js"))) {
  copier(join("node_modules/tesseract.js-core", f), f);
}
copier("node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz", "fra.traineddata.gz");
console.log("ocr : fichiers prêts dans", dest);

// Lecture des PDF (relevés bancaires) : le travailleur de pdf.js, servi par
// l'application elle-même.
const destPdf = "public/pdfjs";
mkdirSync(destPdf, { recursive: true });
if (existsSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs")) {
  copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", join(destPdf, "pdf.worker.min.mjs"));
  console.log("pdf : travailleur prêt dans", destPdf);
} else console.warn("pdf : pdfjs-dist introuvable");
