/**
 * Extraction des mots d'un relevé, dans le navigateur — rien ne quitte
 * l'appareil :
 * - PDF avec texte : pdf.js donne chaque morceau de texte et sa position ;
 * - PDF scanné ou photo : rendu en image puis OCR (tesseract), mot par mot.
 * La lecture du tableau elle-même est dans `releve-mise-en-page.ts`.
 */
import type { Mot } from "./releve-mise-en-page";

type Progression = (etape: string) => void;

/** Un morceau de texte pdf.js découpé en mots, positions réparties à la lettre. */
function decouper(texte: string, x: number, y: number, largeur: number, h: number): Mot[] {
  const mots: Mot[] = [];
  const parLettre = texte.length ? largeur / texte.length : 0;
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texte))) {
    mots.push({ texte: m[0], x: x + m.index * parLettre, y, l: m[0].length * parLettre, h });
  }
  return mots;
}

async function chargerPdf(octets: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  return pdfjs.getDocument({ data: new Uint8Array(octets) }).promise;
}

/** Mots d'un PDF, page par page ; une page sans texte (scan) part à l'OCR. */
export async function motsDuPdf(octets: ArrayBuffer, progres: Progression): Promise<Mot[][]> {
  const doc = await chargerPdf(octets);
  const pages: Mot[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    progres(`Lecture de la page ${n} / ${doc.numPages}`);
    const page = await doc.getPage(n);
    const vue = page.getViewport({ scale: 1 });
    const contenu = await page.getTextContent();
    const mots: Mot[] = [];
    for (const item of contenu.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const [, , c, d, e, f] = item.transform as number[];
      const h = Math.hypot(c, d) || item.height || 10;
      mots.push(...decouper(item.str, e, vue.height - f - h, item.width, h));
    }
    if (mots.length >= 15) {
      pages.push(mots);
      continue;
    }
    // Page scannée : rendue à 2× puis lue par OCR.
    progres(`Page ${n} scannée : lecture de l'image`);
    const vue2 = page.getViewport({ scale: 2 });
    const toile = document.createElement("canvas");
    toile.width = Math.ceil(vue2.width);
    toile.height = Math.ceil(vue2.height);
    await page.render({ canvas: toile, viewport: vue2 }).promise;
    pages.push(await motsParOcr(toile, progres));
  }
  return pages;
}

/**
 * Prépare une image pour l'OCR : agrandie si elle est petite (l'OCR lit mal
 * sous ~1 500 px de large), en niveaux de gris et contrastée — le même
 * traitement qui fait passer une photo de facture de « illisible » à « lue ».
 */
export async function preparerImage(source: Blob): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(source);
  const echelle = image.width < 1500 ? Math.min(2.5, 2000 / image.width) : 1;
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  const ctx = toile.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  // Niveaux de gris étirés entre les 2 % les plus sombres et les plus clairs.
  const pixels = ctx.getImageData(0, 0, toile.width, toile.height);
  const d = pixels.data;
  const histo = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) histo[Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114)]++;
  const n = d.length / 4;
  let bas = 0;
  let haut = 255;
  for (let c = 0, cumul = 0; c < 256; c++) if ((cumul += histo[c]) > n * 0.02) { bas = c; break; }
  for (let c = 255, cumul = 0; c >= 0; c--) if ((cumul += histo[c]) > n * 0.02) { haut = c; break; }
  const plage = Math.max(1, haut - bas);
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    const v = Math.max(0, Math.min(255, ((g - bas) * 255) / plage));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(pixels, 0, 0);
  return toile;
}

type MotOcr = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };
type BlocOcr = { paragraphs: { lines: { words: MotOcr[] }[] }[] };

/** OCR mot par mot, avec la boîte de chaque mot. */
export async function motsParOcr(image: HTMLCanvasElement | Blob, progres: Progression): Promise<Mot[]> {
  const toile = image instanceof Blob ? await preparerImage(image) : image;
  progres("Lecture du texte (OCR)");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    gzip: true,
  });
  try {
    const { data } = await worker.recognize(toile, {}, { blocks: true });
    const blocs = ((data as unknown as { blocks?: BlocOcr[] }).blocks ?? []) as BlocOcr[];
    return blocs.flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.flatMap((l) =>
          l.words.map((w) => ({
            texte: w.text,
            x: w.bbox.x0,
            y: w.bbox.y0,
            l: w.bbox.x1 - w.bbox.x0,
            h: w.bbox.y1 - w.bbox.y0,
          }))
        )
      )
    );
  } finally {
    await worker.terminate();
  }
}
