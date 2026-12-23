/**
 * Couleur de la structure — valeur par défaut et validation.
 *
 * Fichier **pur** : aucun accès base, aucune API Next. C'est voulu, parce
 * que quatre endroits très différents en ont besoin — la feuille de style
 * de l'interface, le rendu des PDF (logique pure et testée), le gabarit
 * d'e-mail et le layout racine. Une constante recopiée dans quatre fichiers
 * finit par diverger, et une pièce sort alors d'une autre couleur que
 * l'écran qui l'a produite.
 *
 * La valeur paramétrée vit sous la clé `apparence.couleurPrimaire` ; ce
 * module ne fait que donner le repli et dire ce qui est lisible.
 */

/**
 * Bleu d'encre. Neutre, lisible sur blanc comme sur noir, et assez éloigné
 * du vert « encaissé », de l'ambre « à surveiller » et du rouge « en
 * retard » pour ne jamais se confondre avec un état de la comptabilité.
 *
 * La même valeur est écrite une fois dans `globals.css` (`--primary-base`),
 * comme repli de la feuille de style si la page est servie sans paramétrage.
 */
export const COULEUR_PRIMAIRE_DEFAUT = "#2c4a7c";

/** Une couleur hexadécimale `#rgb` ou `#rrggbb`, et rien d'autre. */
const HEX = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Normalise une couleur saisie, ou rend `null`.
 *
 * Une valeur fantaisiste injectée telle quelle dans une variable CSS ne
 * casserait pas la page : elle la rendrait **sans couleur de marque**, ce
 * qui est difficile à diagnostiquer — rien n'est en erreur, tout est juste
 * terne. On préfère refuser et retomber sur le défaut.
 */
export function couleurValide(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const t = brut.trim();
  if (!HEX.test(t)) return null;
  return t.startsWith("#") ? t.toLowerCase() : `#${t.toLowerCase()}`;
}

/* ------------------------------------------------------------------ */
/* Couleur secondaire (barre latérale), contraste et palettes          */
/* ------------------------------------------------------------------ */

/** Bandeau de navigation par défaut : un bleu nuit presque noir. */
export const COULEUR_SECONDAIRE_DEFAUT = "#1b2331";

export type Palette = { code: string; nom: string; primaire: string; secondaire: string };

/**
 * Cinq palettes proposées : la couleur des boutons et des courbes, et celle
 * de la barre latérale. Chacune est vérifiée par le test de contraste.
 */
export const PALETTES: Palette[] = [
  { code: "encre", nom: "Encre", primaire: COULEUR_PRIMAIRE_DEFAUT, secondaire: COULEUR_SECONDAIRE_DEFAUT },
  { code: "grenat", nom: "Grenat", primaire: "#9f1239", secondaire: "#2a0f16" },
  { code: "foret", nom: "Forêt", primaire: "#166534", secondaire: "#0f2418" },
  { code: "graphite", nom: "Graphite", primaire: "#27272a", secondaire: "#0f0f10" },
  { code: "ocean", nom: "Océan", primaire: "#0e7490", secondaire: "#0b2530" },
];

function rvb(hex: string): [number, number, number] {
  const h = (couleurValide(hex) ?? "#000000").slice(1);
  const plein = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(plein.slice(i, i + 2), 16)) as [number, number, number];
}

/** Luminance relative WCAG 2.x, de 0 (noir) à 1 (blanc). */
export function luminance(hex: string): number {
  const [r, v, b] = rvb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

/** Rapport de contraste WCAG entre deux couleurs, de 1 à 21. */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Mélange linéaire de deux couleurs (`part` de `a`), en hexadécimal. */
export function melanger(a: string, b: string, part: number): string {
  const ca = rvb(a);
  const cb = rvb(b);
  return `#${ca
    .map((c, i) => Math.round(c * part + cb[i] * (1 - part)).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Une barre latérale claire appelle un texte sombre, et inversement. */
export function barreClaire(secondaire: string): boolean {
  return contraste(secondaire, "#ffffff") < contraste(secondaire, "#111827");
}

/**
 * Couleurs du texte de la barre latérale, déduites de son fond. Posées en
 * variables sur <html> pour le thème clair ; le thème sombre assombrit la
 * barre et garde un texte clair.
 */
export function texteBarre(secondaire: string) {
  return barreClaire(secondaire)
    ? { fort: "#111827", normal: "#374151", discret: "#6b7280" }
    : { fort: "#ffffff", normal: "#ccd3df", discret: "#8792a5" };
}

export type Alerte = { niveau: "attention" | "info"; message: string };

/**
 * Ce qui risque de mal se lire avec deux couleurs choisies.
 *
 * - le texte blanc des boutons sur la couleur principale (4,5:1 attendu) ;
 * - la barre latérale ni claire ni sombre : aucun texte n'y est net ;
 * - l'élément actif de la barre, teinté de la couleur principale, qui se
 *   confond avec le fond de la barre.
 */
export function verifierPalette(primaire: string, secondaire: string): Alerte[] {
  const alertes: Alerte[] = [];
  const boutons = contraste(primaire, "#ffffff");
  if (boutons < 3) {
    alertes.push({ niveau: "attention", message: "Couleur principale trop claire : le texte blanc des boutons sera illisible." });
  } else if (boutons < 4.5) {
    alertes.push({ niveau: "info", message: "Couleur principale un peu claire : le texte des boutons manque de contraste." });
  }
  const texte = texteBarre(secondaire);
  if (contraste(secondaire, texte.normal) < 4.5) {
    alertes.push({ niveau: "attention", message: "Barre latérale ni claire ni sombre : son texte se lira mal. Choisissez une teinte plus marquée." });
  }
  const actif = barreClaire(secondaire) ? primaire : melanger(primaire, "#ffffff", 0.8);
  if (contraste(actif, secondaire) < 2) {
    alertes.push({ niveau: "attention", message: "Les deux couleurs sont trop proches : l'élément actif de la barre ne se distinguera pas." });
  }
  return alertes;
}
