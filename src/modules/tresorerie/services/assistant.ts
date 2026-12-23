/**
 * Assistant de l'application — **sans modèle de langage**, logique pure,
 * testée.
 *
 * Une question (écrite ou dictée, en français ou en anglais) est ramenée à
 * une **intention** (solde, recettes d'un mois, factures impayées, budget,
 * client, déclaration, aide, créer une facture, saisir une dépense) et à des
 * **entités** (mois, montant, nom de client ou de projet reconnu dans les
 * listes de l'application). La réponse est ensuite calculée sur les données,
 * jamais inventée. L'aide est une recherche dans des fiches rédigées (une
 * « RAG » sans génération : le passage le plus proche est rendu tel quel).
 */

export type Langue = "fr" | "en";

export type Intention =
  | { type: "solde" }
  | { type: "recettes" | "depenses"; mois: string }
  | { type: "impayees" }
  | { type: "a-envoyer" }
  | { type: "budget"; poste: string | null }
  | { type: "client"; nom: string }
  | { type: "declaration"; mois: string }
  | { type: "cotisations" }
  | { type: "dons" }
  | { type: "chiffre-affaires" }
  | { type: "cheques" }
  | { type: "echeances" }
  | { type: "dernieres-operations" }
  | { type: "creer-facture"; projetId: string | null; projet: string | null; montantHT: number | null }
  | { type: "saisir-depense"; montant: number | null; tiers: string; categorie: string | null }
  | { type: "aide"; reponse: AideTrouvee | null };

export type ContexteAssistant = {
  /** AAAA-MM-JJ du jour, pour « ce mois-ci », « le mois dernier ». */
  aujourdhui: string;
  clients: string[];
  projets: { id: string; nom: string; client: string }[];
  postesBudget: string[];
};

export const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, " ")
    .replace(/[^a-z0-9,.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Langue de la question (pour la reconnaissance vocale et la réponse). */
export function langue(question: string): Langue {
  const q = ` ${normaliser(question)} `;
  const en = (q.match(/ (the|what|how|show|our|my|unpaid|invoices?|revenue|income|expenses?|balance|create|add|in|of|for|is|are) /g) ?? []).length;
  const fr = (q.match(/ (le|la|les|des|du|quel|quelle|quels|combien|nos|notre|factures?|recettes|depenses|solde|cree|ajoute|de|pour|est|sont) /g) ?? []).length;
  return en > fr ? "en" : "fr";
}

/* ------------------------------------------------------------------ */
/* Entités                                                             */
/* ------------------------------------------------------------------ */

const MOIS: [RegExp, number][] = [
  [/\bjanv(ier)?\b|\bjan(uary)?\b/, 1],
  [/\bfevr?(ier)?\b|\bfeb(ruary)?\b/, 2],
  [/\bmars\b|\bmarch\b/, 3],
  [/\bavr(il)?\b|\bapril\b/, 4],
  [/\bmai\b|\bmay\b/, 5],
  [/\bjuin\b|\bjune\b/, 6],
  [/\bjuil(let)?\b|\bjuly\b/, 7],
  [/\baout\b|\baug(ust)?\b/, 8],
  [/\bsept(embre)?\b|\bsep(tember)?\b/, 9],
  [/\boct(obre|ober)?\b/, 10],
  [/\bnov(embre|ember)?\b/, 11],
  [/\bdec(embre|ember)?\b/, 12],
];

/** Mois cité (« janvier », « le mois dernier », « this month »), AAAA-MM. */
export function lireMois(question: string, aujourdhui: string): string | null {
  const q = normaliser(question);
  const [a, m] = aujourdhui.split("-").map(Number);
  const decaler = (n: number) => {
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  if (/mois dernier|mois precedent|last month|previous month/.test(q)) return decaler(-1);
  if (/ce mois|mois en cours|this month|current month/.test(q)) return decaler(0);
  for (const [re, n] of MOIS) {
    if (!re.test(q)) continue;
    const an = q.match(/\b(20\d{2})\b/);
    // Sans année : le dernier mois de ce nom, jamais dans le futur.
    const annee = an ? Number(an[1]) : n > m ? a - 1 : a;
    return `${annee}-${String(n).padStart(2, "0")}`;
  }
  return null;
}

/** Montant cité : « 1500 », « 1 500,250 dinars », « 2000 DT ». */
export function lireMontantCite(question: string): number | null {
  const m = question.match(/(\d{1,3}(?:[\s.]\d{3})+|\d+)(?:[,.](\d{1,3}))?\s*(?:dt|tnd|dinars?|d\b)?/i);
  if (!m) return null;
  const n = Number(`${m[1].replace(/[\s.]/g, "")}.${m[2] ?? "0"}`);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const VIDES = new Set(["de", "du", "des", "la", "le", "les", "et", "pour", "sur", "sarl", "sa", "ste", "societe", "the", "of", "for", "fictive", "a", "au"]);

/**
 * Nom de la liste cité dans la question, à une faute de frappe (ou de
 * dictée) près : on compare mot à mot, en ignorant les mots vides.
 */
export function reconnaitreNom(question: string, noms: string[]): string | null {
  const mots = normaliser(question).split(" ").filter((w) => w.length >= 3 && !VIDES.has(w));
  let meilleur: { nom: string; score: number } | null = null;
  for (const nom of noms) {
    const parts = normaliser(nom).split(" ").filter((w) => w.length >= 3 && !VIDES.has(w));
    if (!parts.length) continue;
    let trouves = 0;
    for (const p of parts) {
      if (mots.some((w) => w === p || (p.length >= 5 && distance(w, p) <= (p.length >= 8 ? 2 : 1)))) trouves++;
    }
    const score = trouves / parts.length + (trouves ? trouves * 0.01 : 0);
    if (trouves && (!meilleur || score > meilleur.score)) meilleur = { nom, score };
  }
  return meilleur && meilleur.score >= 0.5 ? meilleur.nom : null;
}

/* ------------------------------------------------------------------ */
/* Aide : fiches rédigées, recherche par mots                          */
/* ------------------------------------------------------------------ */

export type FicheAide = { question: string; reponse: string; lien: string; mots: string };
export type AideTrouvee = FicheAide & { score: number };

export const AIDE: FicheAide[] = [
  { question: "Comment faire une facture ?", reponse: "Factures › « Nouvelle facture » : choisissez l'affaire (ou créez-la), le montant HT et l'échéance, puis « Émettre la facture ». Le PDF se produit depuis la ligne de la facture.", lien: "/tresorerie/factures", mots: "facture facturer emettre invoice create bill client" },
  { question: "Comment corriger ou annuler une facture ?", reponse: "Une facture émise ne s'efface pas : sur sa ligne, « Avoirs » puis « Annuler toute la facture » ou un avoir partiel. Le timbre déjà dû n'est pas restitué.", lien: "/tresorerie/factures", mots: "annuler corriger avoir erreur facture cancel credit note" },
  { question: "Comment enregistrer une dépense ou une recette ?", reponse: "Opérations › « Nouvelle opération » : tiers, montant, catégorie du budget, compte (caisse ou banque). Photographiez la pièce au même moment.", lien: "/tresorerie/flux", mots: "depense recette operation saisir enregistrer sortie entree expense income record" },
  { question: "Comment faire la déclaration mensuelle ?", reponse: "Déclarations : saisissez les factures reçues et les agios du mois, vérifiez la liquidation, puis « Clôturer et générer le document ». Les mois se clôturent dans l'ordre, même sans activité.", lien: "/tresorerie/declaration", mots: "declaration tva mensuelle cloturer deposer impots tax return monthly" },
  { question: "Comment calculer la retenue à la source ?", reponse: "Dans la facture reçue, choisissez le type de prestataire : l'application applique le taux (1 %, 1,5 %, 3 %, 10 %, 15 %…) dès 1 000 DT TTC pour les achats, et le certificat s'établit depuis la ligne.", lien: "/tresorerie/declaration", mots: "retenue source ras certificat taux withholding tax" },
  { question: "Comment rapprocher la banque ?", reponse: "Caisse et banque › « Importer un relevé » : PDF, photo ou CSV. Les lignes se rapprochent des opérations ; celles qui manquent s'ajoutent en un clic.", lien: "/tresorerie/caisse", mots: "rapprochement releve banque extrait compte bank statement reconcile pdf" },
  { question: "Comment inscrire un adhérent ?", reponse: "Saisissez sa cotisation dans Opérations (catégorie Cotisations), puis dans Reçus « Inscrire l'adhérent » : son identité alimente le registre des adhérents et le reçu.", lien: "/tresorerie/recus", mots: "adherent membre cotisation inscrire recrutement member join fee" },
  { question: "Comment émettre un reçu ?", reponse: "Reçus : chaque encaissement sans pièce apparaît ; choisissez le type de reçu et « Générer le reçu ». La numérotation est continue.", lien: "/tresorerie/recus", mots: "recu don cotisation generer receipt" },
  { question: "Comment préparer le budget ?", reponse: "Budget : une ligne par poste, mois par mois ; le réalisé se calcule tout seul depuis les opérations. « Exporter en PDF » pour l'assemblée générale.", lien: "/tresorerie/budget", mots: "budget previsionnel poste prevoir plan forecast" },
  { question: "Comment scanner une pièce ?", reponse: "Sur une opération ou une facture reçue : « Photographier » ou « Choisir dans la galerie », placez les coins, puis « Redresser » : la pièce devient un PDF propre.", lien: "/tresorerie/flux", mots: "scanner photo piece justificatif camera galerie scan receipt" },
  { question: "Comment relancer un client ?", reponse: "Factures : sur une facture non réglée, les icônes e-mail et WhatsApp ouvrent un message prêt (numéro, montant, échéance) ; « Envoyer » joint le PDF.", lien: "/tresorerie/factures", mots: "relancer relance client impaye retard remind reminder" },
  { question: "Que faire en cas de mot de passe oublié ?", reponse: "Sur l'écran de connexion, « Mot de passe oublié ? » avec un code de secours (généré dans Mon compte). Sinon, un administrateur le redéfinit.", lien: "/compte", mots: "mot passe oublie code secours password forgot reset" },
  { question: "Comment changer les couleurs ?", reponse: "Administration › Paramétrage › Apparence : palettes toutes faites ou couleurs personnalisées, avec « Réinitialiser l'apparence ».", lien: "/admin/parametrage", mots: "couleur theme apparence palette color" },
  { question: "Comment déclarer les salaires et le FOPROLOS ?", reponse: "Déclarations › « Salaires et autres lignes » : retenue sur salaires (IRPP), contribution sociale de solidarité, FOPROLOS (1 % des salaires bruts), TFP. Chaque ligne s'ajoute au montant à verser et figure sur le document.", lien: "/tresorerie/declaration", mots: "salaires salarie employe paie foprolos tfp css irpp employeur payroll salary" },
  { question: "Comment saisir une facture reçue dont je n'ai que le TTC ?", reponse: "Dans « Enregistrer une facture reçue », le champ « Vous avez le TTC ? » calcule le HT d'après le taux, le timbre et les autres taxes. Si la facture a plusieurs taux, renseignez aussi « TVA de la facture ».", lien: "/tresorerie/declaration", mots: "ttc hors taxe calculer ht facture recue montant toutes taxes" },
  { question: "Qu'est-ce que le prorata de TVA ?", reponse: "Un assujetti partiel (code TVA « P » du matricule) ne déduit qu'une part de la TVA : Administration › Paramétrage › « Prorata de déduction de TVA (%) », d'après le chiffre d'affaires taxable de l'an passé.", lien: "/admin/parametrage", mots: "prorata assujetti partiel deduction pourcentage tva partielle" },
  { question: "Comment ajouter un fournisseur ?", reponse: "Registres › Registre des fournisseurs : nom, matricule fiscal (vérifié avant tout engagement), nature de la prestation et évaluation.", lien: "/tresorerie/registres/fournisseurs", mots: "fournisseur prestataire ajouter registre matricule supplier vendor" },
  { question: "Comment enregistrer un don ?", reponse: "Registres › Registre des aides, dons, donations et legs : donateur (avec CIN), nature (numéraire ou en nature), origine (publique ou privée, nationale ou étrangère), montant. Le reçu de don se génère ensuite.", lien: "/tresorerie/registres/dons", mots: "don donation legs aide donateur enregistrer registre donation gift" },
  { question: "Comment suivre les chèques et les dettes ?", reponse: "Registres › Registre des chèques et dettes : chèques émis ou reçus en circulation, dettes et pénalités, avec échéance ; marquez-les soldés une fois réglés.", lien: "/tresorerie/registres/cheques-dettes", mots: "cheque dette circulation penalite emis recu suivre check debt" },
  { question: "Comment gérer l'inventaire et les amortissements ?", reponse: "Inventaire : chaque bien (ordinateur, mobilier…) avec sa valeur, sa date d'achat et sa durée ; l'amortissement annuel se calcule seul.", lien: "/tresorerie/inventaire", mots: "inventaire amortissement amortir bien materiel ordinateur mobilier immobilisation asset depreciation" },
  { question: "Comment faire un bon de commande ?", reponse: "Facturation › Bons de commande : fournisseur, lignes et montant ; le bon numéroté s'imprime en PDF.", lien: "/tresorerie/bons-commande", mots: "bon commande achat commander purchase order" },
  { question: "Où sont les éléments supprimés ?", reponse: "La corbeille (icône en bas de la barre latérale) garde tout ce qui est supprimé pendant 30 jours ; un clic le restaure.", lien: "/corbeille", mots: "supprime supprimer corbeille restaurer efface poubelle deleted trash restore" },
  { question: "Qui a modifié quoi ?", reponse: "Le journal d'activité (icône en bas de la barre latérale) trace chaque écriture : qui, quoi, quand.", lien: "/journal", mots: "journal activite historique trace qui modifie audit log modification" },
  { question: "Comment ajouter un utilisateur ?", reponse: "Administration › Comptes : créez le compte (administrateur, trésorier ou lecteur) ; la personne change son mot de passe dans Mon compte à la première connexion.", lien: "/admin/utilisateurs", mots: "utilisateur compte ajouter role lecteur tresorier administrateur acces user account" },
  { question: "Quels sont nos points forts ?", reponse: "Statistiques : répartition des recettes et des dépenses, points forts et points de vigilance de l'exercice, évolution du solde.", lien: "/tresorerie/statistiques", mots: "statistiques points forts vigilance analyse repartition graphique stats" },
  { question: "Comment suivre les échéances fiscales ?", reponse: "Fiscalité › Échéances : le calendrier des obligations (TVA, retenues, déclaration d'employeur avant le 30 avril), avec rappels à J-7.", lien: "/tresorerie/fiscalite", mots: "echeance calendrier rappel obligation fiscale date limite deadline" },
  { question: "Comment faire un rapport financier ?", reponse: "Caisse et banque › « Rapport financier » : choisissez le mois de début et de fin (un trimestre calme tient en un seul rapport), un titre si vous voulez, puis « Générer le rapport ». Il contient les soldes, les graphiques réalisé / prévu et le suivi du budget ; il est rangé dans Documents.", lien: "/tresorerie/caisse", mots: "rapport financier mensuel trimestriel periode generer graphique report monthly quarterly" },
  { question: "Comment modifier un rapport dans Word ?", reponse: "Documents : sur la ligne du rapport, « Word » télécharge une version .docx à retoucher (constats, pistes d'amélioration), à ouvrir dans Word, LibreOffice ou Google Docs.", lien: "/documents", mots: "word docx modifier retoucher editer rapport export edit google docs" },
  { question: "Comment déposer un rapport déjà rédigé ?", reponse: "Caisse et banque › « Rapport financier » › « Ou déposer un rapport déjà rédigé » : période, titre et fichier PDF ou Word. Il rejoint la bibliothèque des documents.", lien: "/tresorerie/caisse", mots: "deposer televerser importer rapport existant upload pdf word" },
  { question: "La facture électronique me concerne-t-elle ?", reponse: "Si l'association est assujettie à la TVA et facture des services, oui depuis 2026 : voir Veille juridique, qui le déduit de votre matricule fiscal.", lien: "/tresorerie/veille", mots: "facture electronique ttn el fatoora loi veille obligation e-invoicing" },
];

const MOTS_VIDES_AIDE = new Set(["comment", "faire", "une", "un", "le", "la", "les", "des", "de", "du", "je", "on", "how", "do", "to", "a", "the", "i", "est", "ce", "que", "quoi", "qui", "pour", "mon", "ma", "mes", "nos", "notre"]);

/** Fiche d'aide la plus proche de la question (mots en commun, pondérés). */
export function chercherAide(question: string): AideTrouvee | null {
  const mots = normaliser(question).split(" ").filter((w) => w.length >= 3 && !MOTS_VIDES_AIDE.has(w));
  if (!mots.length) return null;
  const documents = AIDE.map((f) => normaliser(`${f.question} ${f.mots}`).split(" "));
  // Poids inverse de la fréquence : un mot rare (« avoir ») compte plus
  // qu'un mot partout (« facture »).
  const idf = (w: string) => Math.log(1 + AIDE.length / (1 + documents.filter((d) => d.some((x) => x.startsWith(w.slice(0, 5)))).length));
  let meilleure: AideTrouvee | null = null;
  AIDE.forEach((fiche, i) => {
    let score = 0;
    for (const w of mots) if (documents[i].some((x) => x === w || (w.length >= 5 && x.startsWith(w.slice(0, 5))))) score += idf(w);
    if (score > 0 && (!meilleure || score > meilleure.score)) meilleure = { ...fiche, score };
  });
  return meilleure && (meilleure as AideTrouvee).score >= 0.6 ? meilleure : null;
}

/* ------------------------------------------------------------------ */
/* Intention                                                           */
/* ------------------------------------------------------------------ */

const A = (re: RegExp, q: string) => re.test(q);

/** Ce qu'il faut retenir d'une réponse pour comprendre la question suivante. */
export type Suite = { type: "recettes" | "depenses" | "declaration"; mois: string } | { type: "client"; nom: string };

/**
 * Ramène une question à une intention, ou à l'aide en dernier recours.
 * `precedente` : le sujet de la question d'avant, pour « et février ? »,
 * « et pour Alpha Conseil ? ».
 */
export function comprendre(question: string, c: ContexteAssistant, precedente?: Suite | null): Intention {
  const q = normaliser(question);
  const mois = lireMois(question, c.aujourdhui);
  const moisOuCourant = mois ?? c.aujourdhui.slice(0, 7);

  // Suite de conversation : une question courte qui ne dit que le mois ou
  // le nom reprend le sujet précédent.
  if (precedente && (/^(et|and|pour|for|what about|ou|sinon)\b/.test(q) || q.split(" ").length <= 3)) {
    if (mois && precedente.type !== "client") return { type: precedente.type, mois };
    const client = reconnaitreNom(question, c.clients);
    if (client && /^(et|and|pour|for|what about)\b/.test(q)) return { type: "client", nom: client };
  }

  // Actions : toujours une carte de confirmation, jamais exécutées d'office.
  if (A(/\b(fais|faire|fait|cree|creer|etablis|etablir|emets|emettre|genere|make|create|issue|prepare)\b.*\bfactures?\b|\binvoice\b.*\b(for|of)\b/, q) && !A(/\bcomment\b|\bhow\b/, q)) {
    const projet =
      reconnaitreNom(question, c.projets.map((p) => p.nom)) ??
      (() => {
        const client = reconnaitreNom(question, c.clients);
        return client ? (c.projets.find((p) => p.client === client)?.nom ?? null) : null;
      })();
    const p = projet ? c.projets.find((x) => x.nom === projet) : undefined;
    return { type: "creer-facture", projetId: p?.id ?? null, projet: p?.nom ?? null, montantHT: lireMontantCite(question) };
  }
  if (A(/\b(ajoute|ajouter|enregistre|enregistrer|saisis|saisir|note|add|record|log)\b.*\b(depenses?|sortie|achat|paiement|expense|payment)\b/, q) && !A(/\bcomment\b|\bhow\b/, q)) {
    const montant = lireMontantCite(question);
    const poste = reconnaitreNom(question, c.postesBudget);
    const apres = question.split(/\b(?:pour|chez|à|a|for|to|at)\b/i).slice(1).join(" ").replace(/\d[\d\s.,]*\s*(dt|tnd|dinars?)?/gi, "").trim();
    return { type: "saisir-depense", montant, tiers: apres.slice(0, 80) || "Dépense", categorie: poste };
  }

  if (A(/\bcomment\b|\bhow (do|can|to)\b|\bou trouver\b|\bwhere\b/, q)) {
    return { type: "aide", reponse: chercherAide(question) };
  }
  if (A(/\b(dernieres? operations?|dernieres? (transactions?|mouvements?|ecritures?)|last (transactions?|operations?)|recent transactions?)\b/, q)) return { type: "dernieres-operations" };
  if (A(/\b(dons?|donateurs?|donations?|legs|donors?)\b/, q)) return { type: "dons" };
  if (A(/\b(chiffre d affaires|\bca\b|plus gros clients?|meilleurs? clients?|principaux clients|turnover|top clients?|biggest clients?|sales)\b/, q)) return { type: "chiffre-affaires" };
  if (A(/\b(cheques?|dettes?|checks?|debts?)\b/, q)) return { type: "cheques" };
  if (A(/\b(echeances?|echeancier|deadline|due dates?|a cloturer|prochaine declaration|date limite|calendrier fiscal)\b/, q)) return { type: "echeances" };
  if (A(/\b(impayee?s?|non payee?s?|a encaisser|en retard|qui nous doit|creances?|unpaid|overdue|outstanding|owe)\b/, q)) return { type: "impayees" };
  if (A(/\b(a envoyer|pas envoyee?s?|sans pdf|to send|not sent)\b/, q)) return { type: "a-envoyer" };
  if (A(/\b(declaration|tva a payer|a verser|impots? du mois|tax return|vat)\b/, q)) return { type: "declaration", mois: moisOuCourant };
  if (A(/\b(recettes?|revenus?|encaissements?|entrees?|rentrees?|gagne|income|revenue|earned|received)\b/, q)) return { type: "recettes", mois: moisOuCourant };
  if (A(/\b(depenses?|decaissements?|sorties?|depense|achats?|expenses?|spend|spent|spending|costs?)\b/, q)) return { type: "depenses", mois: moisOuCourant };
  if (A(/\b(budget|previsionnel|prevu|forecast|planned)\b/, q)) return { type: "budget", poste: reconnaitreNom(question, c.postesBudget) };
  if (A(/\b(cotisations?|adherents?|membres?|members?|dues)\b/, q)) return { type: "cotisations" };
  if (A(/\b(solde|tresorerie|combien (on a|avons|reste)|en caisse|en banque|balance|cash|how much (money|do we have))\b/, q)) return { type: "solde" };

  const client = reconnaitreNom(question, c.clients);
  if (client) return { type: "client", nom: client };
  return { type: "aide", reponse: chercherAide(question) };
}
