import { formaterDate, montantEnLettres } from "./structure";
import { LIBELLES_RECU, type NatureRecu } from "./gabarits/recu-encaissement";

/**
 * Champs calculés des modèles officiels (facture, reçus).
 *
 * Les actions d'émission remettent des données brutes (un montant, une
 * date, un membre ou un tiers). Le modèle, lui, veut des champs prêts à
 * imprimer : le montant en chiffres **et** en lettres, les coordonnées du
 * payeur sans ligne vide, l'objet du paiement. Les deux sortes de reçus
 * (cotisation et encaissement) n'ont pas les mêmes noms de champs : ils
 * sont ramenés ici aux mêmes jetons, pour qu'un seul modèle serve à tous.
 *
 * Fonctions pures : testées sans base ni PDF.
 */

const texte = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Lignes « Libellé : valeur » des seules valeurs renseignées. Un modèle
 * imprimerait sinon « CIN : » suivi d'un blanc pour une entreprise.
 */
export function lignesPresentes(lignes: [string, unknown][]): string {
  return lignes
    .filter(([, v]) => texte(v) !== "")
    .map(([libelle, v]) => (libelle ? `${libelle} : ${texte(v)}` : texte(v)))
    .join("\n");
}

/**
 * « 2 381,000 » : trois décimales et une espace ordinaire entre les milliers
 * (l'espace fine insécable de `Intl` manque à certaines polices embarquées).
 */
export function montantLisible(montant: number): string {
  const [entier, decimales] = Math.abs(montant).toFixed(3).split(".");
  return `${montant < 0 ? "-" : ""}${entier.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${decimales}`;
}

/** « 2 381,000 » ou « 2381.5 » → nombre ; 0 si illisible. */
export function lireMontant(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(texte(v).replace(/[\s\u00a0\u202f]/g, "").replace(/DT$/i, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** « +21670000000 » (format des liens WhatsApp) → « +216 70 000 000 » à l'impression. */
export function telephoneLisible(v: unknown): string {
  const t = texte(v).replace(/\s+/g, "");
  const tn = t.match(/^(\+216)?(\d{2})(\d{3})(\d{3})$/);
  return tn ? `${tn[1] ? "+216 " : ""}${tn[2]} ${tn[3]} ${tn[4]}` : texte(v);
}

/** Coordonnées de l'association, pour l'en-tête et le pied des pièces. */
export function jetonsIdentite(id: Record<string, unknown>): Record<string, string> {
  return {
    coordonneesJE: lignesPresentes([
      ["", id.adresseJE],
      ["MF", id.matriculeFiscal],
      ["Tél.", telephoneLisible(id.telephoneJE)],
      ["E-mail", id.emailJE],
    ]),
    contactsJE: lignesPresentes([
      ["Téléphone", telephoneLisible(id.telephoneJE)],
      ["E-mail", id.emailJE],
      ["Site web", id.siteJE],
    ]),
    banqueJE: lignesPresentes([
      ["Banque", id.banque],
      ["RIB", id.compteBancaire],
    ]),
  };
}

/** Jetons d'un reçu, quelle que soit sa famille (cotisation, don, vente…). */
export function jetonsRecu(code: string, d: Record<string, unknown>): Record<string, unknown> {
  const montant = lireMontant(d.montant);
  const payeur = texte(d.payeur ?? d.membre ?? d.tiers);
  const libelles = LIBELLES_RECU[code as NatureRecu];
  const objetRecu =
    texte(d.objetRecu) ||
    (code === "RECU_COTISATION"
      ? `Cotisation annuelle ${texte(d.mandat)}`.trim()
      : texte(d.objet) || libelles?.objet || "Paiement");
  const brute = d.datePaiement ?? d.date;
  const date = brute instanceof Date ? formaterDate(brute) : texte(brute);
  const chiffres = `${montantLisible(montant)} DT`;
  return {
    titreRecu: texte(d.titrePersonnalise) || libelles?.titre || "Reçu",
    payeur,
    // Nom repris des premiers modèles, qui l'appelaient ainsi.
    cotisant: payeur,
    identitePayeur: lignesPresentes([
      ["CIN", d.cin],
      ["E-mail", d.email],
      ["Téléphone", telephoneLisible(d.telephone)],
      ["Adresse", d.adresse],
    ]),
    objetRecu,
    date,
    datePaiement: date,
    montantChiffres: chiffres,
    montantLettres: `${majuscule(montantEnLettres(montant))}.`,
    modePaiement: texte(d.modePaiement) || "Espèces",
    qualiteEmetteur: texte(d.qualiteEmetteur) || "Trésorier",
    lignes: Array.isArray(d.lignes) && d.lignes.length ? d.lignes : [{ designation: objetRecu, quantite: 1, total: chiffres }],
  };
}

/** Jetons d'une facture client : client sans ligne vide, net à payer en lettres. */
export function jetonsFacture(d: Record<string, unknown>): Record<string, unknown> {
  const net = lireMontant(d.netAPayer ?? d.totalTTC);
  return {
    identiteClient: lignesPresentes([
      ["", d.adresseClient],
      ["MF", d.matriculeClient],
    ]),
    netAPayer: montantLisible(net),
    montantLettres: `${majuscule(montantEnLettres(net))}.`,
  };
}

/**
 * Tous les jetons d'une pièce : identité, champs calculés, puis les données
 * de la pièce elle-même — un champ qu'elle porte garde sa valeur.
 */
export function completerJetons(
  code: string,
  donnees: Record<string, unknown>,
  identite: Record<string, unknown>
): Record<string, unknown> {
  const calcules = code.startsWith("RECU_") ? jetonsRecu(code, donnees) : code === "FACTURE_CLIENT" ? jetonsFacture(donnees) : {};
  return { ...identite, ...jetonsIdentite(identite), ...calcules, ...sansVides(donnees, calcules) };
}

/** Les données de la pièce, sauf les vides qui écraseraient un champ calculé. */
function sansVides(d: Record<string, unknown>, calcules: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(d).filter(([k, v]) => !(k in calcules) || (v !== undefined && v !== null && v !== "")));
}
