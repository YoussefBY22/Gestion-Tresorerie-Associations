"use server";

import { z } from "zod";
import { connectDb } from "@/lib/db";
import { exigerModuleEtPermission } from "@/lib/autorisation";
import { can } from "@/modules/core/rbac";
import { MandatModel } from "@/modules/core/models";
import { ClientModel, CotisationModel, ProjetModel } from "@/modules/base/models";
import { DocumentModel } from "@/modules/documents/models";
import { AvoirModel, BudgetPrevisionnelModel, ChequeOuDetteModel, DeclarationMensuelleModel, DonModel, FactureModel, FicheClientModel, FluxTresorerieModel } from "@/modules/tresorerie/models";
import { calculerDeclarationDuMois, soldesActuels } from "@/modules/tresorerie/actions/fiscal";
import { comprendre, langue as devinerLangue, type Langue, type Suite } from "@/modules/tresorerie/services/assistant";
import { libelleMois, netAPayerFacture } from "@/modules/tresorerie/services/fiscal";
import { dt } from "@/lib/montants";
import { lienEmail, lienWhatsApp } from "@/lib/liens-contact";

export type ReponseAssistant = {
  texte: string;
  /** Sujet à garder pour comprendre la question suivante (« et février ? »). */
  suite?: Suite;
  lignes?: { libelle: string; valeur: string }[];
  lien?: { libelle: string; href: string };
  confirmation?:
    | { type: "facture"; projetId: string; projet: string; montantHT: number; echeance: string }
    | { type: "depense"; montant: number; tiers: string; categorie: string }
    | { type: "recette"; montant: number; tiers: string; categorie: string }
    | { type: "encaissement"; factureId: string; numero: string; client: string; montant: number }
    | { type: "agio"; mois: string; montantHT: number; libelle: string }
    | { type: "rapport"; mois: string; moisFin: string };
  /** Liens prêts (relance par e-mail ou WhatsApp). */
  liens?: { libelle: string; href: string }[];
  /** Page à ouvrir tout de suite (« ouvre le budget »). */
  aller?: string;
  langue: Langue;
};

const df = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/**
 * Répond à une question sur les données de l'association — **uniquement**
 * l'exercice actif et avec les droits de la personne connectée. Aucune
 * requête n'est fabriquée à partir du texte : la question choisit une
 * intention parmi une liste fermée, et chaque intention a son calcul.
 */
export async function repondreAssistant(question: string, precedente?: Suite | null): Promise<ReponseAssistant> {
  const session = await exigerModuleEtPermission("tresorerie", "lire");
  const texteQuestion = z.string().trim().min(1).max(300).parse(question);
  const suitePrecedente = z
    .union([
      z.object({ type: z.enum(["recettes", "depenses", "declaration"]), mois: z.string().regex(/^\d{4}-\d{2}$/) }),
      z.object({ type: z.literal("client"), nom: z.string().max(150) }),
    ])
    .nullish()
    .catch(null)
    .parse(precedente);
  const lg = devinerLangue(texteQuestion);
  const t = (fr: string, en: string) => (lg === "en" ? en : fr);
  // « d'octobre », « d'avril », mais « de mars ».
  const de = (libelle: string) => (/^[aeiouyéèh]/i.test(libelle) ? `d'${libelle}` : `de ${libelle}`);
  // Le mois dans la langue de la question.
  const nomMois = (m: string) =>
    lg === "en"
      ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`))
      : libelleMois(m);

  await connectDb();
  const mandat = await MandatModel.findOne({ statut: "ACTIF" }).select("_id annee debut").lean();
  if (!mandat) return { texte: t("Aucun exercice actif.", "No active financial year."), langue: lg };

  const [clients, projets, budget] = await Promise.all([
    ClientModel.find({}).select("organisation").lean(),
    ProjetModel.find({}).select("nom client").lean(),
    BudgetPrevisionnelModel.findOne({ mandat: mandat._id }).select("lignes").lean(),
  ]);
  const nomClient = new Map(clients.map((c) => [String(c._id), c.organisation ?? ""]));
  const lignesBudget = (budget?.lignes ?? []).filter((l) => l.libelle);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  // Factures à encaisser (net après avoirs) : « encaisse la F-012 », « Delta a payé ».
  const facturesOuvertes = await FactureModel.find({ mandat: mandat._id, statut: "EMISE" })
    .select("numero montantHT tauxTVA timbreFiscal projet echeance")
    .lean();
  const avoirsOuverts = await AvoirModel.find({ facture: { $in: facturesOuvertes.map((f) => f._id) } }).select("facture montantHT").lean();
  const creditOuvert = new Map<string, number>();
  for (const a of avoirsOuverts) creditOuvert.set(String(a.facture), (creditOuvert.get(String(a.facture)) ?? 0) + a.montantHT);
  const projetsParId = new Map(projets.map((p) => [String(p._id), p]));
  const enAttente = facturesOuvertes
    .map((f) => {
      const p = projetsParId.get(String(f.projet));
      return {
        id: String(f._id),
        numero: f.numero,
        client: (p && nomClient.get(String(p.client))) || p?.nom || "",
        net: netAPayerFacture({ ...f, avoirsHT: creditOuvert.get(String(f._id)) ?? 0 }),
        echeance: f.echeance,
      };
    })
    .filter((f) => f.net > 0);

  const intention = comprendre(texteQuestion, {
    aujourdhui,
    clients: clients.map((c) => c.organisation ?? "").filter(Boolean),
    projets: projets.map((p) => ({ id: String(p._id), nom: p.nom, client: nomClient.get(String(p.client)) ?? "" })),
    postesBudget: lignesBudget.map((l) => l.libelle as string),
    facturesEnAttente: enAttente.map((f) => ({ id: f.id, numero: f.numero, client: f.client })),
  }, suitePrecedente);
  const reponse = await calculer();
  // Le sujet de cette réponse, pour la question suivante.
  if (intention.type === "recettes" || intention.type === "depenses" || intention.type === "declaration") {
    reponse.suite = { type: intention.type, mois: intention.mois };
  } else if (intention.type === "client") reponse.suite = { type: "client", nom: intention.nom };
  return reponse;

  async function calculer(): Promise<ReponseAssistant> {
    if (!mandat) return { texte: t("Aucun exercice actif.", "No active financial year."), langue: lg };

  const fluxDuMois = async (mois: string, type: "ENCAISSEMENT" | "DECAISSEMENT") => {
    const debut = new Date(`${mois}-01T00:00:00.000Z`);
    const fin = new Date(debut);
    fin.setUTCMonth(fin.getUTCMonth() + 1);
    return FluxTresorerieModel.find({ mandat: mandat._id, type, date: { $gte: debut, $lt: fin } }).select("montant categorie tiers").lean();
  };

  switch (intention.type) {
    case "solde": {
      const s = await soldesActuels(mandat._id);
      return {
        texte: t(`Trésorerie : ${dt(s.total)}.`, `Cash position: ${dt(s.total)}.`),
        lignes: [
          { libelle: t("Caisse", "Cash box"), valeur: dt(s.caisse) },
          { libelle: t("Banque", "Bank"), valeur: dt(s.banque) },
        ],
        lien: { libelle: t("Caisse et banque", "Cash and bank"), href: "/tresorerie/caisse" },
        langue: lg,
      };
    }
    case "recettes":
    case "depenses": {
      const entree = intention.type === "recettes";
      const flux = await fluxDuMois(intention.mois, entree ? "ENCAISSEMENT" : "DECAISSEMENT");
      const total = flux.reduce((s, f) => s + f.montant, 0);
      const parCategorie = new Map<string, number>();
      for (const f of flux) parCategorie.set(f.categorie, (parCategorie.get(f.categorie) ?? 0) + f.montant);
      const mois = nomMois(intention.mois);
      return {
        texte: entree
          ? t(`Recettes ${de(mois)} : ${dt(total)} (${flux.length} opération${flux.length > 1 ? "s" : ""}).`, `Income for ${mois}: ${dt(total)} (${flux.length} transactions).`)
          : t(`Dépenses ${de(mois)} : ${dt(total)} (${flux.length} opération${flux.length > 1 ? "s" : ""}).`, `Expenses for ${mois}: ${dt(total)} (${flux.length} transactions).`),
        lignes: [...parCategorie.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([libelle, v]) => ({ libelle, valeur: dt(v) })),
        lien: { libelle: t("Opérations", "Transactions"), href: "/tresorerie/flux" },
        langue: lg,
      };
    }
    case "impayees":
    case "a-envoyer": {
      const factures = await FactureModel.find({ mandat: mandat._id, statut: "EMISE" }).select("numero montantHT tauxTVA timbreFiscal echeance projet").lean();
      const avoirs = await AvoirModel.find({ facture: { $in: factures.map((f) => f._id) } }).select("facture montantHT").lean();
      const credite = new Map<string, number>();
      for (const a of avoirs) credite.set(String(a.facture), (credite.get(String(a.facture)) ?? 0) + a.montantHT);
      let liste = factures
        .map((f) => ({ f, net: netAPayerFacture({ ...f, avoirsHT: credite.get(String(f._id)) ?? 0 }) }))
        .filter((x) => x.net > 0);
      if (intention.type === "a-envoyer") {
        const pdfs = await DocumentModel.find({ modele: "FACTURE_CLIENT", objetType: "Facture", objetId: { $in: liste.map((x) => x.f._id) } }).select("objetId").lean();
        const avecPdf = new Set(pdfs.map((d) => String(d.objetId)));
        liste = liste.filter((x) => !avecPdf.has(String(x.f._id)));
      }
      const projetParId = new Map(projets.map((p) => [String(p._id), p]));
      const total = liste.reduce((s, x) => s + x.net, 0);
      return {
        texte:
          intention.type === "impayees"
            ? t(`${liste.length} facture${liste.length > 1 ? "s" : ""} à encaisser, ${dt(total)} au total.`, `${liste.length} unpaid invoices, ${dt(total)} in total.`)
            : t(`${liste.length} facture${liste.length > 1 ? "s" : ""} sans PDF produit, donc pas encore envoyée${liste.length > 1 ? "s" : ""}.`, `${liste.length} invoices have no PDF yet (not sent).`),
        lignes: liste.slice(0, 8).map(({ f, net }) => {
          const p = projetParId.get(String(f.projet));
          const enRetard = new Date(f.echeance) < new Date();
          return {
            libelle: `${f.numero} · ${(p && nomClient.get(String(p.client))) || p?.nom || ""}`,
            valeur: `${dt(net)}${enRetard ? t(" · en retard", " · overdue") : ` · ${df.format(new Date(f.echeance))}`}`,
          };
        }),
        lien: { libelle: t("Factures", "Invoices"), href: "/tresorerie/factures" },
        langue: lg,
      };
    }
    case "declaration": {
      const { declaration: d } = await calculerDeclarationDuMois(mandat._id, intention.mois);
      return {
        texte: t(`Déclaration ${de(nomMois(intention.mois))} : ${dt(d.montantAPayer)} à verser.`, `${nomMois(intention.mois)} tax return: ${dt(d.montantAPayer)} to pay.`),
        lignes: [
          { libelle: t("TVA à payer", "VAT payable"), valeur: dt(d.tvaAPayer) },
          ...(d.tvaAReporter ? [{ libelle: t("Crédit de TVA reporté", "VAT credit carried forward"), valeur: dt(-d.tvaAReporter) }] : []),
          { libelle: t("Droit de timbre", "Stamp duty"), valeur: dt(d.emises.totalTimbres) },
          { libelle: t("Retenues à la source", "Withholding tax"), valeur: dt(d.recues.totalRAS) },
          ...(d.autres ?? []).map((l) => ({ libelle: l.libelle, valeur: dt(l.montant) })),
        ],
        lien: { libelle: t("Déclarations", "Tax returns"), href: `/tresorerie/declaration?mois=${intention.mois}` },
        langue: lg,
      };
    }
    case "budget": {
      const flux = await FluxTresorerieModel.find({ mandat: mandat._id }).select("type montant categorie").lean();
      const lignes = lignesBudget
        .filter((l) => !intention.poste || l.libelle === intention.poste)
        .map((l) => {
          const produit = String(l.section).startsWith("RECETTES");
          const prevu = (l.valeursMensuelles ?? []).reduce((s: number, v: number) => s + (v ?? 0), 0);
          const realise = flux.filter((f) => f.categorie === l.libelle && f.type === (produit ? "ENCAISSEMENT" : "DECAISSEMENT")).reduce((s, f) => s + f.montant, 0);
          return { libelle: l.libelle as string, prevu, realise };
        });
      if (intention.poste && lignes[0]) {
        const l = lignes[0];
        const pc = l.prevu ? Math.round((l.realise / l.prevu) * 100) : 0;
        return {
          texte: t(`${l.libelle} : ${dt(l.realise)} réalisés sur ${dt(l.prevu)} prévus (${pc} %).`, `${l.libelle}: ${dt(l.realise)} spent of ${dt(l.prevu)} planned (${pc}%).`),
          lien: { libelle: "Budget", href: "/tresorerie/budget" },
          langue: lg,
        };
      }
      const depassements = lignes.filter((l) => l.prevu > 0 && l.realise > l.prevu);
      return {
        texte: t(
          `${lignes.length} postes au budget ; ${depassements.length} dépassé${depassements.length > 1 ? "s" : ""}.`,
          `${lignes.length} budget lines; ${depassements.length} over budget.`
        ),
        lignes: (depassements.length ? depassements : lignes.slice(0, 5)).map((l) => ({ libelle: l.libelle, valeur: `${dt(l.realise)} / ${dt(l.prevu)}` })),
        lien: { libelle: "Budget", href: "/tresorerie/budget" },
        langue: lg,
      };
    }
    case "cotisations": {
      const cotisations = await CotisationModel.find({ mandat: mandat._id }).select("payee montant").lean();
      const payees = cotisations.filter((x) => x.payee);
      return {
        texte: t(
          `${payees.length} cotisation${payees.length > 1 ? "s" : ""} payée${payees.length > 1 ? "s" : ""} sur ${cotisations.length} (${dt(payees.reduce((s, x) => s + (x.montant ?? 0), 0))}).`,
          `${payees.length} of ${cotisations.length} membership fees paid.`
        ),
        lien: { libelle: t("Registre des cotisations", "Membership register"), href: "/tresorerie/registres/cotisations" },
        langue: lg,
      };
    }
    case "dons": {
      const dons = await DonModel.find({ mandat: mandat._id }).select("donateur montant nature origine").lean();
      const total = dons.reduce((t, d) => t + (d.montant ?? 0), 0);
      const etrangers = dons.filter((d) => String(d.origine ?? "").includes("ETRANG")).length;
      return {
        texte: t(`${dons.length} don${dons.length > 1 ? "s" : ""} sur l'exercice, ${dt(total)} au total.`, `${dons.length} donations this year, ${dt(total)} in total.`),
        lignes: [
          ...dons
            .sort((a, b) => (b.montant ?? 0) - (a.montant ?? 0))
            .slice(0, 5)
            .map((d) => ({ libelle: d.donateur, valeur: d.montant ? dt(d.montant) : t("en nature", "in kind") })),
          ...(etrangers ? [{ libelle: t("D'origine étrangère", "From abroad"), valeur: String(etrangers) }] : []),
        ],
        lien: { libelle: t("Registre des dons", "Donations register"), href: "/tresorerie/registres/dons" },
        langue: lg,
      };
    }
    case "chiffre-affaires": {
      // Facturé HT sur l'exercice, avoirs déduits, et les plus gros clients.
      const factures = await FactureModel.find({ mandat: mandat._id }).select("montantHT projet").lean();
      const avoirsCA = await AvoirModel.find({ facture: { $in: factures.map((f) => f._id) } }).select("facture montantHT").lean();
      const creditCA = new Map<string, number>();
      for (const a of avoirsCA) creditCA.set(String(a.facture), (creditCA.get(String(a.facture)) ?? 0) + a.montantHT);
      const projetParId = new Map(projets.map((p) => [String(p._id), p]));
      const parClient = new Map<string, number>();
      let total = 0;
      for (const f of factures) {
        const ht = Math.max(0, f.montantHT - (creditCA.get(String(f._id)) ?? 0));
        total += ht;
        const p = projetParId.get(String(f.projet));
        const nom = (p && nomClient.get(String(p.client))) || p?.nom || t("Autre", "Other");
        parClient.set(nom, (parClient.get(nom) ?? 0) + ht);
      }
      return {
        texte: t(`Chiffre d'affaires facturé de l'exercice : ${dt(total)} HT (avoirs déduits).`, `Revenue invoiced this year: ${dt(total)} excl. VAT (credit notes deducted).`),
        lignes: [...parClient.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([libelle, v]) => ({ libelle, valeur: dt(v) })),
        lien: { libelle: t("Factures", "Invoices"), href: "/tresorerie/factures" },
        langue: lg,
      };
    }
    case "cheques": {
      const encours = await ChequeOuDetteModel.find({ mandat: mandat._id, statut: "EN_COURS" }).select("type tiers montant dateEcheance").sort({ dateEcheance: 1 }).lean();
      return {
        texte: t(
          `${encours.length} chèque${encours.length > 1 ? "s" : ""} ou dette${encours.length > 1 ? "s" : ""} en cours, ${dt(encours.reduce((s, c) => s + c.montant, 0))}.`,
          `${encours.length} cheques or debts outstanding.`
        ),
        lignes: encours.slice(0, 6).map((c) => ({
          libelle: `${String(c.type).toLowerCase().replace(/_/g, " ")} · ${c.tiers}`,
          valeur: `${dt(c.montant)}${c.dateEcheance ? ` · ${df.format(new Date(c.dateEcheance))}` : ""}`,
        })),
        lien: { libelle: t("Registre des chèques et dettes", "Cheques and debts"), href: "/tresorerie/registres/cheques-dettes" },
        langue: lg,
      };
    }
    case "echeances": {
      // Mois échus non clôturés, puis la prochaine date limite (le 28 du mois suivant).
      const declarations = await DeclarationMensuelleModel.find({ mandat: mandat._id }).select("mois statut").lean();
      const closes = new Set(declarations.filter((x) => x.statut !== "BROUILLON").map((x) => x.mois));
      const moisCourant = aujourdhui.slice(0, 7);
      const aCloturer: string[] = [];
      // Le 1er juillet à minuit en Tunisie est le 30 juin à 23 h UTC : +12 h.
      const d0 = mandat.debut ? new Date(new Date(mandat.debut).getTime() + 12 * 3600 * 1000) : new Date(`${aujourdhui.slice(0, 4)}-01-01T00:00:00Z`);
      const debut = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1));
      for (let d = new Date(debut); ; d.setUTCMonth(d.getUTCMonth() + 1)) {
        const m = d.toISOString().slice(0, 7);
        if (m >= moisCourant) break;
        if (!closes.has(m)) aCloturer.push(m);
      }
      const [a, mo] = moisCourant.split("-").map(Number);
      const limite = new Date(Date.UTC(a, mo, 28));
      return {
        texte: aCloturer.length
          ? t(`${aCloturer.length} mois échu${aCloturer.length > 1 ? "s" : ""} à clôturer, le plus ancien d'abord.`, `${aCloturer.length} past months to close, oldest first.`)
          : t("Toutes les déclarations échues sont clôturées.", "All past tax returns are closed."),
        lignes: [
          ...aCloturer.slice(0, 6).map((m) => ({ libelle: nomMois(m), valeur: t("à clôturer", "to close") })),
          { libelle: t(`Déclaration de ${nomMois(moisCourant)}`, `${nomMois(moisCourant)} return`), valeur: t(`avant le ${df.format(limite)}`, `by ${df.format(limite)}`) },
        ],
        lien: { libelle: t("Déclarations", "Tax returns"), href: "/tresorerie/declaration" },
        langue: lg,
      };
    }
    case "dernieres-operations": {
      const flux = await FluxTresorerieModel.find({ mandat: mandat._id }).select("type montant tiers categorie date").sort({ date: -1, createdAt: -1 }).limit(6).lean();
      return {
        texte: t("Dernières opérations :", "Latest transactions:"),
        lignes: flux.map((f) => ({
          libelle: `${df.format(new Date(f.date))} · ${f.tiers}`,
          valeur: `${f.type === "ENCAISSEMENT" ? "+" : "−"}${dt(f.montant)}`,
        })),
        lien: { libelle: t("Opérations", "Transactions"), href: "/tresorerie/flux" },
        langue: lg,
      };
    }
    case "client": {
      const client = clients.find((c) => c.organisation === intention.nom);
      const sesProjets = projets.filter((p) => String(p.client) === String(client?._id));
      const [fiches, factures] = await Promise.all([
        FicheClientModel.find({ projet: { $in: sesProjets.map((p) => p._id) } }).select("contact email telephone").lean(),
        FactureModel.find({ mandat: mandat._id, projet: { $in: sesProjets.map((p) => p._id) } }).select("montantHT tauxTVA timbreFiscal statut").lean(),
      ]);
      const fiche = fiches[0];
      // Net à payer après avoirs : une facture annulée n'est plus due.
      const avoirsClient = await AvoirModel.find({ facture: { $in: factures.map((f) => f._id) } }).select("facture montantHT").lean();
      const crediteClient = new Map<string, number>();
      for (const a of avoirsClient) crediteClient.set(String(a.facture), (crediteClient.get(String(a.facture)) ?? 0) + a.montantHT);
      const reste = factures
        .filter((f) => f.statut === "EMISE")
        .reduce((s, f) => s + netAPayerFacture({ ...f, avoirsHT: crediteClient.get(String(f._id)) ?? 0 }), 0);
      return {
        texte: `${intention.nom}`,
        lignes: [
          ...(fiche?.contact ? [{ libelle: t("Contact", "Contact"), valeur: fiche.contact }] : []),
          ...(fiche?.email ? [{ libelle: "E-mail", valeur: fiche.email }] : []),
          ...(fiche?.telephone ? [{ libelle: t("Téléphone", "Phone"), valeur: fiche.telephone }] : []),
          { libelle: t("Affaires", "Projects"), valeur: String(sesProjets.length) },
          { libelle: t("Factures de l'exercice", "Invoices this year"), valeur: String(factures.length) },
          { libelle: t("Reste à encaisser", "Outstanding"), valeur: dt(reste) },
        ],
        lien: { libelle: t("Registre des clients", "Client register"), href: "/tresorerie/registres/clients" },
        langue: lg,
      };
    }
    case "accueil": {
      if (intention.politesse === "merci") return { texte: t("Avec plaisir.", "You're welcome."), langue: lg };
      return {
        texte: t(
          intention.politesse === "bonjour" ? "Bonjour ! Je réponds sur vos comptes et je fais des saisies pour vous :" : "Je réponds sur vos comptes et je fais des saisies pour vous :",
          "Hello! I answer about your accounts and do entries for you:"
        ),
        lignes: [
          { libelle: t("Questions", "Questions"), valeur: t("solde, recettes, dépenses, impayés, budget, déclaration, dons, chèques, client", "balance, income, expenses, unpaid, budget, tax, donations") },
          { libelle: t("Saisies", "Entries"), valeur: t("facture, dépense, recette, agio, encaissement", "invoice, expense, income, bank fee, payment") },
          { libelle: t("Documents", "Documents"), valeur: t("rapport sur une période, relance d'un client", "period report, client reminder") },
          { libelle: t("Aide", "Help"), valeur: t("« comment … ? » sur chaque page", "“how do I …?” on every page") },
        ],
        langue: lg,
      };
    }
    case "naviguer":
      return { texte: t(`J'ouvre ${intention.page}.`, `Opening ${intention.page}.`), lien: { libelle: intention.page, href: intention.href }, aller: intention.href, langue: lg };
    case "relancer": {
      const aRelancer = enAttente.filter((f) => !intention.client || f.client === intention.client);
      if (!intention.client || !aRelancer.length) {
        return {
          texte: intention.client
            ? t(`${intention.client} n'a aucune facture à régler.`, `${intention.client} has no unpaid invoice.`)
            : t("Quel client relancer ? Par exemple : « relance Medina ».", "Which client? E.g. “remind Medina”."),
          langue: lg,
        };
      }
      const sesProjets = projets.filter((p) => nomClient.get(String(p.client)) === intention.client).map((p) => p._id);
      const fiche = await FicheClientModel.findOne({ projet: { $in: sesProjets } }).select("contact email telephone").lean();
      const total = aRelancer.reduce((s, f) => s + f.net, 0);
      const liste = aRelancer.map((f) => `${f.numero} (${dt(f.net)}, échéance ${df.format(new Date(f.echeance))})`).join(", ");
      const message = `${fiche?.contact ? `Bonjour ${fiche.contact},` : "Bonjour,"}\n\nSauf erreur de notre part, ${aRelancer.length > 1 ? "les factures suivantes restent" : "la facture suivante reste"} à régler : ${liste}, soit ${dt(total)}.\nPourriez-vous nous indiquer la date de règlement prévue ?\n\nCordialement`;
      const sujet = `Rappel — ${aRelancer.map((f) => f.numero).join(", ")}`;
      const mail = lienEmail(fiche?.email, sujet, message);
      const wa = lienWhatsApp(fiche?.telephone, message);
      const liens = [...(mail ? [{ libelle: t("Envoyer l'e-mail", "Send e-mail"), href: mail }] : []), ...(wa ? [{ libelle: "WhatsApp", href: wa }] : [])];
      return {
        texte: liens.length
          ? t(`Relance prête pour ${intention.client} : ${aRelancer.length} facture${aRelancer.length > 1 ? "s" : ""}, ${dt(total)}.`, `Reminder ready for ${intention.client}.`)
          : t(`${intention.client} doit ${dt(total)}, mais sa fiche n'a ni e-mail ni téléphone : complétez le registre des clients.`, `No e-mail or phone on file for ${intention.client}.`),
        lignes: aRelancer.map((f) => ({ libelle: f.numero, valeur: dt(f.net) })),
        liens,
        langue: lg,
      };
    }
    case "creer-facture":
    case "saisir-depense":
    case "saisir-recette":
    case "encaisser-facture":
    case "ajouter-agio":
    case "generer-rapport": {

      if (!can(session.user.roles, "tresorerie", "ecrire")) {
        return { texte: t("Votre compte peut consulter, pas saisir.", "Your account can read, not write."), langue: lg };
      }
      if (intention.type === "creer-facture") {
        if (!intention.projetId || !intention.montantHT) {
          return {
            texte: t(
              "Précisez l'affaire (ou le client) et le montant HT, par exemple : « facture de 1 000 DT pour l'étude de marché Delta ».",
              "Please give the project (or client) and the amount, e.g. “invoice of 1000 for the Delta market study”."
            ),
            langue: lg,
          };
        }
        const echeance = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
        return {
          texte: t("Facture prête à émettre — vérifiez avant de confirmer :", "Invoice ready — check before confirming:"),
          confirmation: { type: "facture", projetId: intention.projetId, projet: intention.projet ?? "", montantHT: intention.montantHT, echeance },
          langue: lg,
        };
      }
      if (intention.type === "encaisser-facture") {
        const f = enAttente.find((x) => x.id === intention.factureId);
        if (!f) {
          const duClient = enAttente.filter((x) => !intention.client || x.client === intention.client);
          return {
            texte: intention.client && !duClient.length
              ? t(`${intention.client} n'a aucune facture à encaisser.`, `${intention.client} has no unpaid invoice.`)
              : t("Quelle facture ? Précisez son numéro :", "Which invoice? Give its number:"),
            lignes: duClient.slice(0, 6).map((x) => ({ libelle: `${x.numero} · ${x.client}`, valeur: dt(x.net) })),
            langue: lg,
          };
        }
        return {
          texte: t("Encaissement prêt — vérifiez avant de confirmer :", "Payment ready — check before confirming:"),
          confirmation: { type: "encaissement", factureId: f.id, numero: f.numero, client: f.client, montant: f.net },
          langue: lg,
        };
      }
      if (intention.type === "ajouter-agio") {
        if (!intention.montantHT) return { texte: t("Quel montant d'agios ?", "What amount of bank fees?"), langue: lg };
        return {
          texte: t(`Agios à ajouter à la déclaration ${de(nomMois(intention.mois))} — vérifiez :`, "Bank fees to add — check:"),
          confirmation: { type: "agio", mois: intention.mois, montantHT: intention.montantHT, libelle: intention.libelle },
          langue: lg,
        };
      }
      if (intention.type === "generer-rapport") {
        return {
          texte: t(
            intention.mois === intention.moisFin ? `Rapport financier ${de(nomMois(intention.mois))} prêt à générer :` : `Rapport ${de(nomMois(intention.mois))} à ${nomMois(intention.moisFin)} prêt à générer :`,
            "Report ready to generate:"
          ),
          confirmation: { type: "rapport", mois: intention.mois, moisFin: intention.moisFin },
          langue: lg,
        };
      }
      if (!intention.montant) {
        return { texte: t("Quel montant ? Par exemple : « dépense de 45 DT pour le transport ».", "What amount? E.g. “expense of 45 for transport”."), langue: lg };
      }
      if (intention.type === "saisir-recette") {
        const categorieR = intention.categorie ?? lignesBudget.find((l) => String(l.section).startsWith("RECETTES"))?.libelle ?? "Divers";
        return {
          texte: t("Recette prête à enregistrer — vérifiez avant de confirmer :", "Income ready — check before confirming:"),
          confirmation: { type: "recette", montant: intention.montant, tiers: intention.tiers, categorie: categorieR as string },
          langue: lg,
        };
      }

      const categorie = intention.categorie ?? lignesBudget.find((l) => !String(l.section).startsWith("RECETTES"))?.libelle ?? "Divers";
      return {
        texte: t("Dépense prête à enregistrer — vérifiez avant de confirmer :", "Expense ready — check before confirming:"),
        confirmation: { type: "depense", montant: intention.montant, tiers: intention.tiers, categorie: categorie as string },
        langue: lg,
      };
    }
    case "aide": {
      if (!intention.reponse) {
        return {
          texte: t(
            "Je n'ai pas compris. Essayez : « Quel est notre solde ? », « Factures impayées », « Revenus de janvier », « Comment faire la déclaration ? »",
            "I didn't understand. Try: “What is our balance?”, “Unpaid invoices”, “Income in January”, “How do I file the tax return?”"
          ),
          langue: lg,
        };
      }
      return { texte: intention.reponse.reponse, lien: { libelle: t("Ouvrir la page", "Open the page"), href: intention.reponse.lien }, langue: lg };
    }
  }
}
}
