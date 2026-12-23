/**
 * Données de démonstration — pour voir l'application pleine.
 *
 * Usage :
 *   npm run demo                 crée et active l'exercice « (démo) »
 *   npm run demo -- --supprimer  le retire, avec tout ce qui lui est rattaché
 *
 * Pourquoi ce script existe : une application de trésorerie vide ne se juge
 * pas. On n'y voit ni un montant à six chiffres qui déborde, ni une liste de
 * cent opérations, ni une facture en retard. C'est pourtant là que se
 * trouvent les défauts d'interface.
 *
 * Trois protections, parce qu'un jeu de données inventé ne doit jamais
 * pouvoir être pris pour de vraies écritures :
 *
 * 1. **Base locale uniquement.** Le script refuse toute adresse qui n'est
 *    pas `localhost` ou `127.0.0.1` : on ne remplit pas par erreur la base
 *    en ligne d'une association.
 * 2. **Un exercice à part, nommé « (démo) ».** Rien n'est ajouté à un
 *    exercice existant ; l'étiquette se lit sur chaque écran.
 * 3. **Un retrait complet.** Toute entité de l'application porte son
 *    exercice (le contrat de `tests/contrats/modeles-mongoose.test.ts` le
 *    garantit) : supprimer tout ce qui pointe vers l'exercice de démo ne
 *    laisse rien derrière.
 *
 * Les données sont **déterministes** : un générateur à graine fixe produit
 * les mêmes montants à chaque lancement, pour qu'une capture d'écran d'avant
 * et d'après une retouche soit comparable.
 */
import mongoose from "mongoose";
import { MandatModel } from "../src/modules/core/models";
import {
  ClientModel,
  CotisationModel,
  MembreModel,
  ProjetModel,
} from "../src/modules/base/models";
import {
  BudgetPrevisionnelModel,
  ChequeOuDetteModel,
  DonModel,
  FactureModel,
  FicheClientModel,
  FluxTresorerieModel,
  MouvementInterneModel,
} from "../src/modules/tresorerie/models";
import "../src/modules/documents/models";

const ANNEE_DEMO = "2026-2027 (démo)";

/* ------------------------------------------------------------------ */
/* Générateur déterministe                                             */
/* ------------------------------------------------------------------ */

let graine = 20262027;
function hasard(): number {
  // mulberry32 : court, rapide, et assez bien réparti pour des montants.
  graine |= 0;
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (min: number, max: number) => min + hasard() * (max - min);
const millimes = (n: number) => Math.round(n * 1000) / 1000;
const choisir = <T>(liste: readonly T[]): T => liste[Math.floor(hasard() * liste.length)];
const jour = (annee: number, mois: number, j: number) => new Date(annee, mois, j, 10, 0, 0);

/* ------------------------------------------------------------------ */
/* Garde-fous                                                          */
/* ------------------------------------------------------------------ */

function exigerBaseLocale(uri: string) {
  const hote = uri.replace(/^mongodb(\+srv)?:\/\/([^@]*@)?/, "").split(/[/:?]/)[0];
  if (hote !== "127.0.0.1" && hote !== "localhost") {
    console.error(`❌ Refusé : la base visée (${hote}) n'est pas locale.`);
    console.error("   Les données de démonstration ne vont que sur une base de ce poste.");
    process.exit(1);
  }
}

/* ------------------------------------------------------------------ */
/* Retrait                                                             */
/* ------------------------------------------------------------------ */

async function supprimer() {
  const mandat = await MandatModel.findOne({ annee: ANNEE_DEMO });
  if (!mandat) {
    console.log("ℹ️  Aucun exercice de démonstration à retirer.");
    return;
  }

  let total = 0;
  for (const nom of mongoose.modelNames()) {
    const modele = mongoose.model(nom);
    const chemin = modele.schema.path("mandat");
    // Seuls les modèles qui rattachent leurs lignes à un exercice par
    // identifiant. KPIHistorique porte l'exercice en texte : il n'en reçoit
    // jamais de la démo, il n'est donc pas concerné.
    if (!chemin || chemin.instance !== "ObjectId") continue;
    const { deletedCount } = await modele.deleteMany({ mandat: mandat._id });
    if (deletedCount) {
      console.log(`   ${String(deletedCount).padStart(4)}  ${nom}`);
      total += deletedCount;
    }
  }
  const etaitActif = mandat.statut === "ACTIF";
  await mandat.deleteOne();

  // L'exercice réel le plus récent redevient actif, s'il n'y en a plus.
  if (etaitActif && !(await MandatModel.exists({ statut: "ACTIF" }))) {
    const dernier = await MandatModel.findOne().sort({ debut: -1 });
    if (dernier) {
      dernier.statut = "ACTIF";
      await dernier.save();
      console.log(`✅ Exercice ${dernier.annee} de nouveau actif.`);
    }
  }
  console.log(`🧹 Démonstration retirée : ${total} ligne(s) et l'exercice.`);
}

/* ------------------------------------------------------------------ */
/* Création                                                            */
/* ------------------------------------------------------------------ */

async function creer() {
  if (await MandatModel.exists({ annee: ANNEE_DEMO })) {
    console.log("ℹ️  L'exercice de démonstration existe déjà.");
    console.log("   Pour repartir de zéro : npm run demo -- --supprimer, puis npm run demo.");
    return;
  }

  const aujourdhui = new Date();
  const debut = new Date(2026, 6, 1);
  const fin = new Date(2027, 5, 30);

  await MandatModel.updateMany({ statut: "ACTIF" }, { $set: { statut: "CLOS" } });
  const mandat = await MandatModel.create({
    annee: ANNEE_DEMO,
    libelle: "Données de démonstration",
    debut,
    fin,
    statut: "ACTIF",
  });
  const m = mandat._id;

  /* --- Budget ------------------------------------------------------ */
  const douze = (valeur: number, saison?: number[]) =>
    Array.from({ length: 12 }, (_, i) => millimes(saison ? valeur * saison[i] : valeur));
  // Rentrée universitaire : septembre et octobre concentrent l'activité.
  const rentree = [0.3, 0.2, 2.6, 2.2, 1, 1, 0.6, 1, 1, 1.2, 0.8, 0.3];
  const lignes = [
    { section: "CHARGES_FIXES", libelle: "Loyer du local", valeurs: douze(450) },
    { section: "CHARGES_FIXES", libelle: "Assurance", valeurs: douze(75) },
    { section: "CHARGES_FIXES", libelle: "Internet et téléphone", valeurs: douze(48) },
    { section: "CHARGES_VARIABLES", libelle: "Fournitures", valeurs: douze(110) },
    { section: "CHARGES_VARIABLES", libelle: "Impression", valeurs: douze(95, rentree) },
    { section: "CHARGES_VARIABLES", libelle: "Transport", valeurs: douze(140) },
    { section: "CHARGES_VARIABLES", libelle: "Événements", valeurs: douze(520, rentree) },
    { section: "AUTRES_DEPENSES", libelle: "Frais bancaires", valeurs: douze(18) },
    { section: "AUTRES_DEPENSES", libelle: "Matériel", valeurs: douze(160) },
    { section: "RECETTES_EXPLOITATION", libelle: "Cotisations", valeurs: douze(260, rentree) },
    { section: "RECETTES_EXPLOITATION", libelle: "Prestations", valeurs: douze(1350) },
    { section: "RECETTES_EXPLOITATION", libelle: "Ventes", valeurs: douze(240) },
    { section: "RECETTES_HORS_EXPLOITATION", libelle: "Dons", valeurs: douze(220) },
    { section: "RECETTES_HORS_EXPLOITATION", libelle: "Subventions", valeurs: [0, 0, 0, 0, 3000, 0, 0, 0, 0, 0, 0, 0] },
  ];
  await BudgetPrevisionnelModel.create({
    mandat: m,
    soldeInitial: 8450.75,
    soldeInitialCaisse: 620,
    seuilTresorerieMin: 2500,
    lignes: lignes.map((l) => ({
      section: l.section,
      libelle: l.libelle,
      valeursMensuelles: l.valeurs,
    })),
  });

  /* --- Opérations -------------------------------------------------- */
  type Flux = {
    type: "ENCAISSEMENT" | "DECAISSEMENT";
    montant: number;
    date: Date;
    tiers: string;
    categorie: string;
    modePaiement: string;
    compte: "CAISSE" | "BANQUE";
    justificatifRef?: string;
  };
  const operations: Flux[] = [];
  let numPiece = 1;
  const piece = () => (hasard() < 0.9 ? `PJ-${String(numPiece++).padStart(4, "0")}` : undefined);
  const ajouter = (f: Omit<Flux, "justificatifRef">) => {
    if (f.date > aujourdhui) return;
    operations.push({ ...f, montant: millimes(f.montant), justificatifRef: piece() });
  };

  /**
   * Une vraie caisse ne descend jamais sous zéro : on ne sort pas d'un tiroir
   * plus qu'il ne contient. Les dépenses en espèces sont donc rejouées dans
   * l'ordre chronologique, et celle qui viderait la caisse passe par carte.
   */
  function realiserCaisse(soldeCaisse: number, versements: { date: Date; montant: number }[]) {
    operations.sort((a, b) => a.date.getTime() - b.date.getTime());
    const sorties = [...versements].sort((a, b) => a.date.getTime() - b.date.getTime());
    let caisse = soldeCaisse;
    let v = 0;
    for (const o of operations) {
      while (v < sorties.length && sorties[v].date <= o.date) caisse -= sorties[v++].montant;
      if (o.compte !== "CAISSE") continue;
      if (o.type === "ENCAISSEMENT") caisse += o.montant;
      else if (o.montant > caisse - 50) {
        o.compte = "BANQUE";
        o.modePaiement = "CARTE";
      } else caisse -= o.montant;
    }
  }

  const prenoms = ["Amira", "Youssef", "Salma", "Karim", "Ines", "Mehdi", "Nour", "Rania", "Hamza", "Lina", "Omar", "Yasmine", "Aziz", "Mariem", "Bilel", "Sarra", "Fares", "Hela", "Ilyes", "Asma"];
  const noms = ["Ben Ali", "Trabelsi", "Gharbi", "Jaziri", "Mansour", "Haddad", "Chaouch", "Bouzid", "Khelifi", "Saidi", "Mejri", "Ferchichi"];
  const personne = () => `${choisir(prenoms)} ${choisir(noms)}`;

  for (let mois = 6; mois <= 11; mois++) {
    const an = 2026;
    ajouter({ type: "DECAISSEMENT", montant: 450, date: jour(an, mois, 5), tiers: "SCI Les Jasmins", categorie: "Loyer du local", modePaiement: "VIREMENT", compte: "BANQUE" });
    ajouter({ type: "DECAISSEMENT", montant: 75, date: jour(an, mois, 8), tiers: "Assurances Comar", categorie: "Assurance", modePaiement: "VIREMENT", compte: "BANQUE" });
    ajouter({ type: "DECAISSEMENT", montant: 47.9, date: jour(an, mois, 12), tiers: "Tunisie Telecom", categorie: "Internet et téléphone", modePaiement: "VIREMENT", compte: "BANQUE" });
    ajouter({ type: "DECAISSEMENT", montant: entre(14, 22), date: jour(an, mois, 28), tiers: "Banque — frais de tenue", categorie: "Frais bancaires", modePaiement: "AUTRE", compte: "BANQUE" });

    const intensite = rentree[mois - 6];
    for (let k = 0; k < Math.round(1.5 * intensite) + 2; k++) {
      ajouter({ type: "DECAISSEMENT", montant: entre(12, 48), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: choisir(["Librairie Al Kitab", "Bureau Plus", "Monoprix"]), categorie: "Fournitures", modePaiement: "ESPECES", compte: "CAISSE" });
      ajouter({ type: "DECAISSEMENT", montant: entre(10, 42), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: choisir(["Transport Yasmine", "Taxi", "SNCFT"]), categorie: "Transport", modePaiement: "ESPECES", compte: "CAISSE" });
    }
    for (let k = 0; k < Math.round(1.2 * intensite); k++) {
      ajouter({ type: "DECAISSEMENT", montant: entre(35, 110), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: "Imprimerie Nouvelle", categorie: "Impression", modePaiement: "CHEQUE", compte: "BANQUE" });
      ajouter({ type: "DECAISSEMENT", montant: entre(160, 460), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: choisir(["Traiteur Dar El Jeld", "Salle des fêtes Carthage", "Sono Événements"]), categorie: "Événements", modePaiement: choisir(["CHEQUE", "VIREMENT"]), compte: "BANQUE" });
      ajouter({ type: "ENCAISSEMENT", montant: entre(60, 320), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: choisir(["Vente de goodies", "Billetterie soirée", "Vente de t-shirts"]), categorie: "Ventes", modePaiement: "ESPECES", compte: "CAISSE" });
    }
    if (hasard() < 0.35) {
      ajouter({ type: "DECAISSEMENT", montant: entre(90, 420), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: choisir(["Mytek", "Tunisianet", "Darty"]), categorie: "Matériel", modePaiement: "VIREMENT", compte: "BANQUE" });
    }
    for (let k = 0; k < Math.round(entre(0, 2)); k++) {
      ajouter({ type: "ENCAISSEMENT", montant: choisir([50, 100, 150, 200, 500]), date: jour(an, mois, Math.floor(entre(1, 28))), tiers: personne(), categorie: "Dons", modePaiement: choisir(["ESPECES", "VIREMENT"]), compte: hasard() < 0.4 ? "CAISSE" : "BANQUE" });
    }
  }
  ajouter({ type: "ENCAISSEMENT", montant: 3000, date: jour(2026, 10, 18), tiers: "Municipalité de Tunis", categorie: "Subventions", modePaiement: "VIREMENT", compte: "BANQUE" });

  /* --- Adhérents et cotisations ------------------------------------ */
  const membres = [];
  for (let i = 0; i < 46; i++) {
    membres.push({
      mandat: m,
      nom: `${prenoms[i % prenoms.length]} ${noms[(i * 7) % noms.length]}`,
      email: `membre${i + 1}@exemple.org`,
      cin: String(10000000 + Math.floor(hasard() * 89999999)),
      statut: "ACTIF",
      dateAdhesion: jour(2026, choisir([8, 8, 9, 9, 10]), Math.floor(entre(1, 28))),
    });
  }
  const membresCrees = await MembreModel.insertMany(membres);
  const cotisations = [];
  for (const membre of membresCrees) {
    const payee = hasard() < 0.82;
    const date = membre.dateAdhesion;
    let fluxId: mongoose.Types.ObjectId | undefined;
    if (payee && date <= aujourdhui) {
      fluxId = new mongoose.Types.ObjectId();
      operations.push({
        _id: fluxId,
        type: "ENCAISSEMENT",
        montant: 30,
        date,
        tiers: membre.nom,
        categorie: "Cotisations",
        modePaiement: "ESPECES",
        compte: "CAISSE",
        justificatifRef: piece(),
      } as Flux);
    }
    cotisations.push({
      mandat: m,
      membre: membre._id,
      montant: 30,
      payee,
      datePaiement: payee ? date : undefined,
      modePaiement: payee ? "ESPECES" : undefined,
      flux: fluxId,
    });
  }
  await CotisationModel.insertMany(cotisations);

  // Les espèces des cotisations sont versées à la banque après la rentrée.
  const versements = [
    { date: jour(2026, 9, 3), montant: 600 },
    { date: jour(2026, 10, 6), montant: 450 },
  ];
  await MouvementInterneModel.insertMany(
    versements.map((v) => ({ mandat: m, sens: "VERSEMENT", ...v, reference: "Versement espèces" }))
  );

  /* --- Clients, affaires et factures -------------------------------- */
  const clients = await ClientModel.insertMany(
    [
      { organisation: "Société Alpha Conseil", contact: "Leïla Mrad", matriculeFiscal: "1234567A/M/N/000" },
      { organisation: "Startup Nova Labs", contact: "Anis Bouraoui", matriculeFiscal: "2345678B/M/N/000" },
      { organisation: "Clinique Les Oliviers", contact: "Dr Hichem Zayani", matriculeFiscal: "3456789C/M/N/000" },
      { organisation: "Groupe Medina Distribution", contact: "Sonia Karray", matriculeFiscal: "4567890D/M/N/000" },
      { organisation: "Institut Supérieur de Gestion", contact: "Walid Ammar", matriculeFiscal: "5678901E/M/N/000" },
      { organisation: "Café culturel Le Patio", contact: "Rym Belhadj", matriculeFiscal: "6789012F/M/N/000" },
    ].map((c) => ({ ...c, mandat: m, adresse: "Tunis", email: "contact@exemple.org" }))
  );

  const affaires = [
    { client: 0, nom: "Étude de marché régionale", ca: 4800, factures: [{ ht: 2400, emission: jour(2026, 7, 20), echeance: jour(2026, 8, 20), payee: jour(2026, 8, 18) }, { ht: 2400, emission: jour(2026, 10, 10), echeance: jour(2026, 11, 10) }] },
    { client: 1, nom: "Refonte du site vitrine", ca: 3600, factures: [{ ht: 1800, emission: jour(2026, 8, 15), echeance: jour(2026, 9, 15), payee: jour(2026, 9, 12) }, { ht: 1800, emission: jour(2026, 11, 1), echeance: jour(2026, 11, 31) }] },
    { client: 2, nom: "Formation aux outils bureautiques", ca: 2250, factures: [{ ht: 2250, emission: jour(2026, 9, 5), echeance: jour(2026, 10, 5), payee: jour(2026, 10, 2) }] },
    { client: 3, nom: "Audit de la chaîne logistique", ca: 7900, factures: [{ ht: 3950, emission: jour(2026, 9, 20), echeance: jour(2026, 10, 20) }, { ht: 3950, emission: jour(2026, 11, 15), echeance: jour(2027, 0, 15) }] },
    { client: 4, nom: "Organisation du forum entreprises", ca: 5200, factures: [{ ht: 2600, emission: jour(2026, 8, 25), echeance: jour(2026, 9, 25), payee: jour(2026, 9, 30) }, { ht: 2600, emission: jour(2026, 11, 5), echeance: jour(2027, 0, 5) }] },
    { client: 5, nom: "Identité visuelle et supports", ca: 1450, factures: [{ ht: 1450, emission: jour(2026, 10, 28), echeance: jour(2026, 11, 28) }] },
    { client: 1, nom: "Application de prise de rendez-vous", ca: 9800, factures: [] },
  ];

  let numFacture = 1;
  for (const a of affaires) {
    const projet = await ProjetModel.create({
      mandat: m,
      nom: a.nom,
      client: clients[a.client]._id,
      type: "PRESTATION",
      statut: a.factures.length && a.factures.every((f) => "payee" in f) ? "LIVRE" : "EN_COURS",
      caSigne: a.ca,
      debut: a.factures[0]?.emission ?? jour(2026, 11, 1),
    });
    await FicheClientModel.create({
      mandat: m,
      projet: projet._id,
      contact: clients[a.client].contact,
      // Coordonnées fictives (domaine exemple.tn) : de quoi essayer la relance.
      email: `contact${a.client + 1}@client.exemple.tn`,
      telephone: `+216 71 ${String(100000 + a.client * 1111).slice(0, 3)} ${String(100 + a.client * 7).padStart(3, "0")}`,
      adresse: "Tunis",
      matriculeFiscal: clients[a.client].matriculeFiscal,
    });
    for (const f of a.factures) {
      if (f.emission > aujourdhui) continue;
      const numero = `F-DEMO-${String(numFacture++).padStart(3, "0")}`;
      const payee = "payee" in f && f.payee && f.payee <= aujourdhui ? f.payee : undefined;
      await FactureModel.create({
        mandat: m,
        projet: projet._id,
        numero,
        montantHT: f.ht,
        tauxTVA: 19,
        timbreFiscal: 1,
        emission: f.emission,
        echeance: f.echeance,
        statut: payee ? "PAYEE" : "EMISE",
        payeeLe: payee,
      });
      if (payee) {
        ajouter({ type: "ENCAISSEMENT", montant: f.ht * 1.19, date: payee, tiers: clients[a.client].organisation, categorie: "Prestations", modePaiement: "VIREMENT", compte: "BANQUE" });
      }
    }
  }

  realiserCaisse(620, versements);
  await FluxTresorerieModel.insertMany(operations.map((o) => ({ ...o, mandat: m })));

  // Registres des dons et des chèques/dettes : quelques lignes réalistes,
  // dont un don sans CIN et une échéance dépassée, pour que les signaux se voient.
  await DonModel.insertMany([
    { donateur: "Fondation Horizon", nature: "NUMERAIRE", montant: 1500, origine: "PRIVEE", provenance: "NATIONALE", date: jour(2026, 10, 4), objet: "Soutien à la saison culturelle", mandat: m },
    { donateur: "Mairie de l'Ariana", nature: "NUMERAIRE", montant: 2000, origine: "PUBLIQUE", provenance: "NATIONALE", date: jour(2026, 9, 18), objet: "Subvention de fonctionnement", mandat: m },
    { donateur: "Karim Bouzid", cin: "08451236", nature: "NUMERAIRE", montant: 200, origine: "PRIVEE", provenance: "NATIONALE", date: jour(2026, 11, 2), objet: "Don individuel", mandat: m },
    { donateur: "Leila Mansour", nature: "NUMERAIRE", montant: 150, origine: "PRIVEE", provenance: "NATIONALE", date: jour(2026, 11, 20), mandat: m },
    { donateur: "Imprimerie du Lac", nature: "NATURE", montant: 350, descriptionNature: "500 affiches A3", origine: "PRIVEE", provenance: "NATIONALE", date: jour(2026, 10, 12), objet: "Communication du gala", mandat: m },
    { donateur: "Association Méditerranée", nature: "NUMERAIRE", montant: 800, origine: "PRIVEE", provenance: "ETRANGERE", date: jour(2026, 8, 28), objet: "Échange de jeunes", mandat: m },
  ]);
  await ChequeOuDetteModel.insertMany([
    { type: "CHEQUE_EMIS", tiers: "Imprimerie du Lac", montant: 420, dateEmission: jour(2026, 11, 15), dateEcheance: jour(2026, 12, 15), statut: "EN_COURS", reference: "0004512", mandat: m },
    { type: "CHEQUE_RECU", tiers: "Société Alpha Conseil", montant: 1190, dateEmission: jour(2026, 10, 30), statut: "SOLDE", reference: "7781203", mandat: m },
    { type: "DETTE", tiers: "Salle des fêtes El Menzah", montant: 600, dateEmission: jour(2026, 9, 10), dateEcheance: jour(2026, 11, 10), statut: "EN_COURS", mandat: m },
    { type: "PENALITE", tiers: "Recette des finances", montant: 45, dateEmission: jour(2026, 10, 5), statut: "ANNULE", mandat: m },
  ]);

  const nbFlux = await FluxTresorerieModel.countDocuments({ mandat: m });
  const nbFactures = await FactureModel.countDocuments({ mandat: m });
  console.log(`✅ Exercice « ${ANNEE_DEMO} » créé et activé.`);
  console.log(`   ${nbFlux} opérations · ${nbFactures} factures · ${membresCrees.length} adhérents · ${clients.length} clients`);
  console.log("   Pour le retirer : npm run demo -- --supprimer");
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("❌ MONGODB_URI manquant (voir .env.example).");
    process.exit(1);
  }
  exigerBaseLocale(uri);
  await mongoose.connect(uri);
  try {
    if (process.argv.includes("--supprimer")) await supprimer();
    else await creer();
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("❌ Échec :", err);
  process.exit(1);
});
