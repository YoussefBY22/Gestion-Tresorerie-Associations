/**
 * Redressement et nettoyage d'une photo de document — logique pure, testée.
 *
 * Tout se fait dans le navigateur, sur les pixels : aucune image n'est
 * envoyée à un service extérieur. Trois étapes, comme un scanner de poche :
 *
 * 1. **Homographie** : les quatre coins du papier sur la photo sont envoyés
 *    sur les quatre coins d'un rectangle (redressement de perspective).
 * 2. **Rééchantillonnage bilinéaire** : chaque pixel du résultat va chercher
 *    sa couleur dans la photo, sans crénelage.
 * 3. **Filtre « document »** : niveaux de gris, puis étirement entre les
 *    percentiles sombres et clairs — le papier devient blanc, l'encre noire,
 *    l'ombre de la main et le jaune de l'éclairage disparaissent.
 */

export type Point = { x: number; y: number };
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
/** Matrice 3×3, ligne par ligne, h33 = 1. */
export type Homographie = number[];

/** Résout A·x = b (Gauss avec pivot partiel). */
function resoudre(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((ligne, i) => [...ligne, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let i = col + 1; i < n; i++) if (Math.abs(m[i][col]) > Math.abs(m[pivot][col])) pivot = i;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    if (Math.abs(m[col][col]) < 1e-12) throw new Error("Coins alignés : redressement impossible.");
    for (let i = col + 1; i < n; i++) {
      const f = m[i][col] / m[col][col];
      for (let j = col; j <= n; j++) m[i][j] -= f * m[col][j];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i][n];
    for (let j = i + 1; j < n; j++) s -= m[i][j] * x[j];
    x[i] = s / m[i][i];
  }
  return x;
}

/** Homographie qui envoie `de[i]` sur `vers[i]` (quatre points chacun). */
export function homographie(de: Point[], vers: Point[]): Homographie {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i];
    const { x: u, y: v } = vers[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...resoudre(a, b), 1];
}

export function appliquer(h: Homographie, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

/** Taille naturelle du document redressé, d'après la longueur de ses bords. */
export function tailleRedressee(coins: Point[]): { largeur: number; hauteur: number } {
  const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const [hg, hd, bd, bg] = coins;
  return {
    largeur: Math.round(Math.max(d(hg, hd), d(bg, bd))),
    hauteur: Math.round(Math.max(d(hg, bg), d(hd, bd))),
  };
}

/**
 * Redresse le quadrilatère `coins` (haut-gauche, haut-droit, bas-droit,
 * bas-gauche) de `source` en un rectangle `largeur × hauteur`.
 */
export function redresser(source: Pixels, coins: Point[], largeur: number, hauteur: number): Pixels {
  const cible = [
    { x: 0, y: 0 },
    { x: largeur - 1, y: 0 },
    { x: largeur - 1, y: hauteur - 1 },
    { x: 0, y: hauteur - 1 },
  ];
  // Pour chaque pixel du résultat, où lire dans la photo ?
  const h = homographie(cible, coins);
  const sortie = new Uint8ClampedArray(largeur * hauteur * 4);
  const { data, width: W, height: H } = source;
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const p = appliquer(h, { x, y });
      const x0 = Math.min(W - 2, Math.max(0, Math.floor(p.x)));
      const y0 = Math.min(H - 2, Math.max(0, Math.floor(p.y)));
      const fx = Math.min(1, Math.max(0, p.x - x0));
      const fy = Math.min(1, Math.max(0, p.y - y0));
      const o = (y * largeur + x) * 4;
      for (let c = 0; c < 3; c++) {
        const i00 = (y0 * W + x0) * 4 + c;
        const i10 = i00 + 4;
        const i01 = i00 + W * 4;
        const i11 = i01 + 4;
        sortie[o + c] =
          data[i00] * (1 - fx) * (1 - fy) + data[i10] * fx * (1 - fy) + data[i01] * (1 - fx) * fy + data[i11] * fx * fy;
      }
      sortie[o + 3] = 255;
    }
  }
  return { data: sortie, width: largeur, height: hauteur };
}

/** Valeur au percentile `p` (0-1) d'un histogramme de 256 cases. */
function percentile(histo: number[], total: number, p: number): number {
  let cumul = 0;
  for (let v = 0; v < 256; v++) {
    cumul += histo[v];
    if (cumul >= total * p) return v;
  }
  return 255;
}

/**
 * Fond de page estimé région par région : le papier le plus clair de chaque
 * bloc, interpolé. Diviser par ce fond efface l'ombre de la main et le
 * dégradé d'une lampe, qu'un réglage global de niveaux ne sait pas ôter.
 */
function fondDePage(gris: Uint8ClampedArray, w: number, h: number, bloc = 32): Float32Array {
  const bx = Math.ceil(w / bloc);
  const by = Math.ceil(h / bloc);
  const fonds = new Float32Array(bx * by);
  for (let j = 0; j < by; j++)
    for (let i = 0; i < bx; i++) {
      let max = 0;
      for (let y = j * bloc; y < Math.min(h, (j + 1) * bloc); y += 2)
        for (let x = i * bloc; x < Math.min(w, (i + 1) * bloc); x += 2) max = Math.max(max, gris[y * w + x]);
      fonds[j * bx + i] = Math.max(40, max);
    }
  // Dilatation : chaque bloc prend le papier le plus clair de ses voisins.
  // Sans elle, une grande zone d'encre (un bandeau d'en-tête plein) prenait
  // l'encre pour du papier et ressortait blanche.
  const rayon = 2;
  const dilates = new Float32Array(bx * by);
  for (let j = 0; j < by; j++)
    for (let i = 0; i < bx; i++) {
      let max = 0;
      for (let dj = -rayon; dj <= rayon; dj++)
        for (let di = -rayon; di <= rayon; di++) {
          const jj = j + dj;
          const ii = i + di;
          if (jj >= 0 && jj < by && ii >= 0 && ii < bx) max = Math.max(max, fonds[jj * bx + ii]);
        }
      dilates[j * bx + i] = max;
    }
  fonds.set(dilates);
  const carte = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(by - 1, Math.max(0, y / bloc - 0.5));
    const j0 = Math.floor(fy);
    const j1 = Math.min(by - 1, j0 + 1);
    const ty = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bx - 1, Math.max(0, x / bloc - 0.5));
      const i0 = Math.floor(fx);
      const i1 = Math.min(bx - 1, i0 + 1);
      const tx = fx - i0;
      carte[y * w + x] =
        fonds[j0 * bx + i0] * (1 - tx) * (1 - ty) +
        fonds[j0 * bx + i1] * tx * (1 - ty) +
        fonds[j1 * bx + i0] * (1 - tx) * ty +
        fonds[j1 * bx + i1] * tx * ty;
    }
  }
  return carte;
}

/** Noir et blanc « document » : papier blanc, encre nette, ombres effacées. */
export function filtreDocument(source: Pixels): Pixels {
  const n = source.width * source.height;
  const brut = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    brut[i] = Math.round(0.299 * source.data[i * 4] + 0.587 * source.data[i * 4 + 1] + 0.114 * source.data[i * 4 + 2]);
  }
  const fond = fondDePage(brut, source.width, source.height);
  const gris = new Uint8ClampedArray(n);
  const histo = new Array<number>(256).fill(0);
  for (let i = 0; i < n; i++) {
    const g = Math.min(255, Math.round((brut[i] / fond[i]) * 235));
    gris[i] = g;
    histo[g]++;
  }
  // Le papier occupe l'essentiel de la page : son blanc se lit haut dans
  // l'histogramme. Le noir est l'encre la plus sombre, mais jamais à moins
  // de 100 niveaux du papier — sinon une page presque vide (un seul trait)
  // prendrait le papier pour de l'encre et virerait au noir.
  const blanc = Math.max(40, percentile(histo, n, 0.9) * 0.97);
  const noir = Math.max(0, Math.min(percentile(histo, n, 0.02), blanc - 100));
  const sortie = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (gris[i] - noir) / (blanc - noir)));
    // Courbe en S douce : renforce l'encre sans boucher les traits fins.
    const v = Math.round(255 * Math.pow(t, 1.6));
    sortie[i * 4] = sortie[i * 4 + 1] = sortie[i * 4 + 2] = v;
    sortie[i * 4 + 3] = 255;
  }
  return { data: sortie, width: source.width, height: source.height };
}

/** Couleur ravivée : niveaux étirés canal par canal (blanc vraiment blanc). */
export function filtreCouleur(source: Pixels): Pixels {
  const n = source.width * source.height;
  const sortie = new Uint8ClampedArray(source.data.length);
  for (let c = 0; c < 3; c++) {
    const histo = new Array<number>(256).fill(0);
    for (let i = 0; i < n; i++) histo[source.data[i * 4 + c]]++;
    const bas = percentile(histo, n, 0.02);
    const haut = Math.max(bas + 10, percentile(histo, n, 0.92));
    for (let i = 0; i < n; i++) {
      sortie[i * 4 + c] = ((source.data[i * 4 + c] - bas) * 255) / (haut - bas);
    }
  }
  for (let i = 0; i < n; i++) sortie[i * 4 + 3] = 255;
  return { data: sortie, width: source.width, height: source.height };
}
