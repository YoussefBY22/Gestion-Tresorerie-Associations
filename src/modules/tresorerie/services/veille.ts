/**
 * Veille juridique et réglementaire — logique pure, testée.
 *
 * Deux sources, sans intelligence artificielle ni service payant :
 * - des **fiches** sur les textes qui s'appliquent aux associations, choisies
 *   selon la situation de l'association (code TVA, dons reçus…) ;
 * - la **détection** des nouveautés dans les flux RSS de la presse
 *   économique tunisienne, filtrées par mots-clés, avec un résumé
 *   **extractif** (les phrases les plus parlantes de l'article, jamais un
 *   texte inventé).
 */

export type ArticleFlux = { titre: string; url: string; publieLe: string | null; description: string };

const decoder = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)))
    .replace(/&(nbsp|#160);/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const balise = (bloc: string, nom: string) => bloc.match(new RegExp(`<${nom}[^>]*>([\\s\\S]*?)</${nom}>`, "i"))?.[1] ?? "";

/** Articles d'un flux RSS 2.0 (titre, lien http(s), date, description). */
export function lireFlux(xml: string): ArticleFlux[] {
  const articles: ArticleFlux[] = [];
  for (const bloc of xml.split(/<item[\s>]/i).slice(1)) {
    const titre = decoder(balise(bloc, "title"));
    const url = decoder(balise(bloc, "link"));
    // Seuls les liens web sont gardés : jamais de « javascript: » venu d'un flux.
    if (!titre || !/^https?:\/\//i.test(url)) continue;
    const date = decoder(balise(bloc, "pubDate"));
    const d = date ? new Date(date) : null;
    articles.push({
      titre,
      url,
      publieLe: d && !Number.isNaN(d.getTime()) ? d.toISOString() : null,
      description: decoder(balise(bloc, "description")).slice(0, 2000),
    });
  }
  return articles;
}

/** Mots qui signalent un texte utile à la trésorerie d'une association. */
export const MOTS_CLES: { mot: RegExp; libelle: string; poids: number }[] = [
  { mot: /\bassociations?\b/i, libelle: "associations", poids: 3 },
  { mot: /d[ée]cret[- ]loi\s*(n°\s*)?(2011[- ]?)?88|2011-88/i, libelle: "décret-loi 2011-88", poids: 4 },
  { mot: /loi de finances/i, libelle: "loi de finances", poids: 3 },
  { mot: /note commune/i, libelle: "note commune", poids: 3 },
  { mot: /facture?s? [ée]lectroniques?|facturation [ée]lectronique|el fatoora|\bTTN\b/i, libelle: "facture électronique", poids: 3 },
  { mot: /retenues? à la source/i, libelle: "retenue à la source", poids: 3 },
  { mot: /\bTVA\b/, libelle: "TVA", poids: 2 },
  { mot: /droit de timbre|timbre fiscal/i, libelle: "timbre", poids: 2 },
  { mot: /d[ée]claration (fiscale|mensuelle)|d[ée]lai de d[ée]p[ôo]t/i, libelle: "déclaration fiscale", poids: 2 },
  { mot: /\bdons?\b|m[ée]c[ée]nat|donations?/i, libelle: "dons", poids: 1 },
  { mot: /donn[ée]es personnelles|\bINPDP\b/i, libelle: "données personnelles", poids: 2 },
  { mot: /commissaire aux comptes|[ée]tats financiers|\bNCT\b/i, libelle: "comptabilité", poids: 2 },
  { mot: /fiscalit[ée]|imp[ôo]ts?\b|\bDGI\b|amnistie fiscale/i, libelle: "fiscalité", poids: 1 },
];

/** Score de pertinence d'un article et mots reconnus. */
export function pertinence(texte: string): { score: number; mots: string[] } {
  const mots: string[] = [];
  let score = 0;
  for (const m of MOTS_CLES) {
    if (m.mot.test(texte)) {
      mots.push(m.libelle);
      score += m.poids;
    }
  }
  return { score, mots };
}

/** Seuil : un sujet fiscal précis, ou deux indices plus faibles. */
export const SEUIL_PERTINENCE = 3;

/**
 * Résumé extractif : les phrases qui portent le plus de mots-clés, dans
 * leur ordre d'origine. Rien n'est reformulé.
 */
export function resumeExtractif(texte: string, nombre = 2): string {
  const phrases = texte
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«"])/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 40 && p.length <= 400);
  if (phrases.length <= nombre) return phrases.join(" ");
  const notees = phrases.map((p, i) => ({ p, i, s: pertinence(p).score + (i === 0 ? 1 : 0) }));
  return notees
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, nombre)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.p)
    .join(" ");
}

/* ------------------------------------------------------------------ */
/* Fiches : les textes qui s'appliquent à l'association                */
/* ------------------------------------------------------------------ */

export type ContexteVeille = {
  /** Code TVA du matricule fiscal (A, B, P, N) ou null s'il manque. */
  codeTVA: "A" | "B" | "P" | "N" | null;
  recoitDesDons: boolean;
  ressourcesAnnuelles: number;
};

export type Fiche = {
  id: string;
  titre: string;
  texte: string;
  resume: string;
  action?: string;
  liens: { libelle: string; url: string }[];
  /** Pourquoi elle s'applique, ou null si elle ne s'applique pas. */
  raison: (c: ContexteVeille) => string | null;
  importance: "obligation" | "a-savoir";
};

const assujetti = (c: ContexteVeille) => c.codeTVA === "A" || c.codeTVA === "B" || c.codeTVA === "P";

export const FICHES: Fiche[] = [
  {
    id: "facture-electronique-2026",
    titre: "Facture électronique obligatoire pour les prestations de services",
    texte: "Loi de finances 2026 (loi n° 2025-17), art. 53 — note commune n° 2/2026",
    resume:
      "Depuis le 1er janvier 2026, les prestataires de services assujettis à la TVA facturent par voie électronique (TTN « El Fatoora »). Sans preuve d'une demande d'adhésion : amende de 100 à 500 DT par facture, plafonnée à 50 000 DT par contrôle.",
    action: "Déposer la demande d'adhésion à TTN ; garder la preuve du dépôt.",
    liens: [{ libelle: "Procédure d'adhésion (idaraty.tn)", url: "https://www.idaraty.tn/fr/procedures/adhesion-au-systeme-de-facturation-electronique" }],
    raison: (c) => (assujetti(c) ? "Votre matricule indique une association assujettie à la TVA." : c.codeTVA === null ? "À vérifier : renseignez le matricule fiscal (Paramétrage)." : null),
    importance: "obligation",
  },
  {
    id: "dl-2011-88-finances",
    titre: "Obligations financières des associations",
    texte: "Décret-loi n° 2011-88 du 24 septembre 2011",
    resume:
      "Recettes et dépenses de plus de 500 DT par virement ou chèque, sans fractionnement ; registre des aides, dons, donations et legs ; documents conservés 10 ans ; états financiers publiés avec le rapport d'audit dans le mois de leur approbation.",
    liens: [{ libelle: "Texte (JORT, IORT)", url: "http://www.iort.gov.tn/" }],
    raison: () => "S'applique à toute association.",
    importance: "obligation",
  },
  {
    id: "commissaire-aux-comptes",
    titre: "Commissaire aux comptes au-delà de 100 000 DT de ressources",
    texte: "Décret-loi n° 2011-88",
    resume: "Une association dont les ressources annuelles dépassent 100 000 DT désigne un commissaire aux comptes inscrit à l'Ordre des experts-comptables ou à la Compagnie des comptables de Tunisie.",
    raison: (c) =>
      c.ressourcesAnnuelles > 100_000
        ? "Vos encaissements de l'exercice dépassent 100 000 DT."
        : c.ressourcesAnnuelles > 70_000
          ? "Vos encaissements approchent le seuil de 100 000 DT."
          : null,
    liens: [],
    importance: "obligation",
  },
  {
    id: "retenue-a-la-source",
    titre: "Retenue à la source sur les paiements aux fournisseurs",
    texte: "Code de l'IRPP et de l'IS, art. 52",
    resume:
      "Les associations retiennent l'impôt sur les honoraires, loyers et achats d'au moins 1 000 DT TTC, le reversent dans la déclaration mensuelle et remettent un certificat de retenue ; déclaration d'employeur avant le 30 avril.",
    liens: [{ libelle: "Code (9anoun.tn)", url: "https://9anoun.tn/fr/kb/codes/code-impot-sur-revenu-personnes-physiques-impot-sur-les-societes/code-impot-sur-revenu-personnes-physiques-impot-sur-les-societes-article-52" }],
    raison: () => "S'applique dès que l'association paie un fournisseur.",
    importance: "obligation",
  },
  {
    id: "donnees-personnelles",
    titre: "Protection des données personnelles des adhérents",
    texte: "Loi organique n° 2004-63 du 27 juillet 2004 — INPDP",
    resume:
      "Les fichiers d'adhérents et de donateurs (CIN, adresses) sont des données personnelles : finalité déclarée, accès limité, conservation proportionnée ; le traitement se déclare auprès de l'INPDP.",
    liens: [{ libelle: "INPDP", url: "https://www.inpdp.nat.tn/" }],
    raison: () => "L'association tient un registre d'adhérents (CIN, adresse).",
    importance: "obligation",
  },
  {
    id: "dons-lf-2026",
    titre: "Dons aux associations : déductions élargies en 2026",
    texte: "Loi de finances 2026",
    resume:
      "La loi de finances 2026 élargit la déduction des dons faits aux associations œuvrant pour l'enfance, les personnes âgées, la famille, les personnes handicapées ou la culture : un argument pour vos campagnes de dons, à confirmer selon votre objet.",
    liens: [],
    raison: (c) => (c.recoitDesDons ? "L'association reçoit des dons." : null),
    importance: "a-savoir",
  },
  {
    id: "nct-45",
    titre: "États financiers des organismes sans but lucratif",
    texte: "Norme comptable tunisienne NCT 45",
    resume: "État de la situation financière, état des produits et des charges, état des flux de trésorerie et notes : les quatre états à produire chaque exercice.",
    liens: [],
    raison: () => "S'applique à la clôture de chaque exercice.",
    importance: "a-savoir",
  },
];

/** Les fiches qui s'appliquent, obligations d'abord. */
export function fichesApplicables(c: ContexteVeille): (Fiche & { pourquoi: string })[] {
  return FICHES.map((f) => ({ ...f, pourquoi: f.raison(c) }))
    .filter((f): f is Fiche & { pourquoi: string } => f.pourquoi !== null)
    .sort((a, b) => (a.importance === b.importance ? 0 : a.importance === "obligation" ? -1 : 1));
}
