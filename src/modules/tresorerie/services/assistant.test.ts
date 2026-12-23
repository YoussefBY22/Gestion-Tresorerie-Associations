import { describe, expect, it } from "vitest";
import { chercherAide, comprendre, langue, lireMois, lireMontantCite, reconnaitreNom, type ContexteAssistant } from "./assistant";

const c: ContexteAssistant = {
  aujourdhui: "2026-12-23",
  clients: ["Delta Services SARL (fictive)", "Société Alpha Conseil", "Clinique Les Oliviers"],
  projets: [
    { id: "p1", nom: "Étude de marché Delta", client: "Delta Services SARL (fictive)" },
    { id: "p2", nom: "Audit de la chaîne logistique", client: "Société Alpha Conseil" },
  ],
  postesBudget: ["Loyer du local", "Transport", "Impression", "Frais bancaires"],
};

describe("entités", () => {
  it("lit les mois en français et en anglais, sans aller dans le futur", () => {
    expect(lireMois("revenus de janvier", "2026-12-23")).toBe("2026-01");
    expect(lireMois("income in March 2027", "2026-12-23")).toBe("2027-03");
    expect(lireMois("le mois dernier", "2026-12-23")).toBe("2026-11");
    expect(lireMois("this month", "2027-01-05")).toBe("2027-01");
    expect(lireMois("dépenses de décembre", "2027-01-05")).toBe("2026-12");
  });

  it("lit un montant dicté", () => {
    expect(lireMontantCite("une facture de 1 500 dinars")).toBe(1500);
    expect(lireMontantCite("45,500 DT pour le taxi")).toBe(45.5);
    expect(lireMontantCite("rien")).toBeNull();
  });

  it("reconnaît un nom malgré une faute de dictée", () => {
    expect(reconnaitreNom("infos sur la clinique les olivier", c.clients)).toBe("Clinique Les Oliviers");
    expect(reconnaitreNom("et alpha conseils ?", c.clients)).toBe("Société Alpha Conseil");
    expect(reconnaitreNom("bonjour", c.clients)).toBeNull();
  });

  it("devine la langue", () => {
    expect(langue("What is our balance?")).toBe("en");
    expect(langue("Quel est notre solde ?")).toBe("fr");
  });
});

describe("suite de conversation", () => {
  it("« et février ? » reprend le sujet précédent avec le nouveau mois", () => {
    expect(comprendre("et février ?", c, { type: "recettes", mois: "2026-01" })).toEqual({ type: "recettes", mois: "2026-02" });
    expect(comprendre("and last month?", c, { type: "depenses", mois: "2026-12" })).toEqual({ type: "depenses", mois: "2026-11" });
    expect(comprendre("et pour Alpha Conseil ?", c, { type: "client", nom: "Clinique Les Oliviers" })).toEqual({ type: "client", nom: "Société Alpha Conseil" });
  });

  it("une vraie nouvelle question ne s'en laisse pas distraire", () => {
    expect(comprendre("Quelles factures sont impayées ?", c, { type: "recettes", mois: "2026-01" })).toEqual({ type: "impayees" });
  });
});

describe("intentions", () => {
  const t = (q: string) => comprendre(q, c);

  it("questions sur les données", () => {
    expect(t("Quel est notre solde ?")).toEqual({ type: "solde" });
    expect(t("What's our cash balance?")).toEqual({ type: "solde" });
    expect(t("Quels sont les revenus de janvier ?")).toEqual({ type: "recettes", mois: "2026-01" });
    expect(t("How much did we spend last month?")).toEqual({ type: "depenses", mois: "2026-11" });
    expect(t("Quelles factures sont impayées ?")).toEqual({ type: "impayees" });
    expect(t("show unpaid invoices")).toEqual({ type: "impayees" });
    expect(t("Quelles factures sont à envoyer ?")).toEqual({ type: "a-envoyer" });
    expect(t("Combien on doit verser pour la déclaration de novembre ?")).toEqual({ type: "declaration", mois: "2026-11" });
    expect(t("Où en est le budget transport ?")).toEqual({ type: "budget", poste: "Transport" });
    expect(t("Combien d'adhérents ont payé leur cotisation ?")).toEqual({ type: "cotisations" });
    expect(t("Clinique Les Oliviers")).toEqual({ type: "client", nom: "Clinique Les Oliviers" });
    expect(t("Combien de dons avons-nous reçus ?")).toEqual({ type: "dons" });
    expect(t("Quel est notre chiffre d'affaires ?")).toEqual({ type: "chiffre-affaires" });
    expect(t("Qui est notre plus gros client ?")).toEqual({ type: "chiffre-affaires" });
    expect(t("Who are our biggest clients?")).toEqual({ type: "chiffre-affaires" });
    expect(t("Quels chèques sont en circulation ?")).toEqual({ type: "cheques" });
    expect(t("Quelle est la prochaine échéance fiscale ?")).toEqual({ type: "echeances" });
    expect(t("Quelles sont les dernières opérations ?")).toEqual({ type: "dernieres-operations" });
  });

  it("actions : une facture ou une dépense à confirmer", () => {
    expect(t("Fais une facture de 1000 dinars pour l'étude de marché Delta")).toEqual({
      type: "creer-facture",
      projetId: "p1",
      projet: "Étude de marché Delta",
      montantHT: 1000,
    });
    expect(t("Create an invoice of 500 for Alpha Conseil")).toMatchObject({ type: "creer-facture", projetId: "p2", montantHT: 500 });
    expect(t("Ajoute une dépense de 45 dinars pour le transport en taxi")).toMatchObject({ type: "saisir-depense", montant: 45, categorie: "Transport" });
  });

  it("aide : « comment … » renvoie la bonne fiche", () => {
    const r = t("Comment annuler une facture ?");
    expect(r.type).toBe("aide");
    expect(r.type === "aide" && r.reponse?.question).toBe("Comment corriger ou annuler une facture ?");
    expect(chercherAide("how do I reconcile my bank statement")?.lien).toBe("/tresorerie/caisse");
    expect(chercherAide("xyzzy")).toBeNull();
    expect(chercherAide("comment faire un rapport trimestriel ?")?.lien).toBe("/tresorerie/caisse");
    expect(chercherAide("Comment déclarer le FOPROLOS ?")?.question).toBe("Comment déclarer les salaires et le FOPROLOS ?");
    expect(chercherAide("j'ai que le TTC de la facture, comment faire ?")?.question).toBe("Comment saisir une facture reçue dont je n'ai que le TTC ?");
    expect(chercherAide("c'est quoi le prorata ?")?.lien).toBe("/admin/parametrage");
    for (const [q, lien] of [
      ["Comment ajouter un fournisseur ?", "/tresorerie/registres/fournisseurs"],
      ["Comment amortir un ordinateur ?", "/tresorerie/inventaire"],
      ["Comment faire un bon de commande ?", "/tresorerie/bons-commande"],
      ["Où sont les éléments supprimés ?", "/corbeille"],
      ["Qui a modifié quoi ?", "/journal"],
      ["Comment ajouter un utilisateur ?", "/admin/utilisateurs"],
      ["Quels sont nos points forts ?", "/tresorerie/statistiques"],
    ]) expect(chercherAide(q)?.lien, q).toBe(lien);
    expect(chercherAide("comment modifier le rapport dans word")?.lien).toBe("/documents");
    expect(chercherAide("comment déposer un rapport déjà rédigé")?.question).toBe("Comment déposer un rapport déjà rédigé ?");
  });
});

describe("batterie difficile : il fait le travail", () => {
  const cx = {
    ...c,
    postesBudget: ["Loyer du local", "Transport", "Impression", "Frais bancaires", "Cotisations", "Prestations"],
    clients: [...c.clients, "Groupe Medina Distribution", "Startup Nova Labs"],
    facturesEnAttente: [
      { id: "f4", numero: "F-DEMO-004", client: "Startup Nova Labs" },
      { id: "f6", numero: "F-DEMO-006", client: "Groupe Medina Distribution" },
      { id: "f7", numero: "F-DEMO-007", client: "Groupe Medina Distribution" },
    ],
  };
  const t = (q: string) => comprendre(q, cx);

  it("langage familier", () => {
    expect(t("on a combien d'argent ?").type).toBe("solde");
    expect(t("c'est quoi notre tréso").type).toBe("solde");
    expect(t("qui ne nous a pas encore payé ?").type).toBe("impayees");
    expect(t("factures pas encore réglées").type).toBe("impayees");
    expect(t("c'est combien la TVA ce mois ?").type).toBe("declaration");
  });

  it("une action niée n'est pas exécutée", () => {
    expect(t("ne crée pas de facture, dis-moi juste le solde").type).toBe("solde");
  });

  it("encaisser par numéro ou par client", () => {
    expect(t("encaisse la facture F-DEMO-004")).toMatchObject({ type: "encaisser-facture", factureId: "f4" });
    expect(t("le client Nova Labs a payé sa facture")).toMatchObject({ type: "encaisser-facture", factureId: "f4" });
    expect(t("encaisse la facture 6")).toMatchObject({ type: "encaisser-facture", factureId: "f6" });
  });

  it("saisies : recette, dépense devinée, agio, rapport, relance, page", () => {
    expect(t("ajoute une recette de 30 dinars cotisation de Sami")).toMatchObject({ type: "saisir-recette", montant: 30, tiers: "Sami", categorie: "Cotisations" });
    expect(t("on a payé 12 dt de taxi")).toMatchObject({ type: "saisir-depense", montant: 12, categorie: "Transport" });
    expect(t("ajoute un agio de 15 dt")).toMatchObject({ type: "ajouter-agio", montantHT: 15 });
    expect(t("fais un rapport d'octobre à décembre")).toEqual({ type: "generer-rapport", mois: "2026-10", moisFin: "2026-12" });
    expect(t("relance Medina")).toEqual({ type: "relancer", client: "Groupe Medina Distribution" });
    expect(t("ouvre le budget")).toMatchObject({ type: "naviguer", href: "/tresorerie/budget" });
    expect(t("je veux voir les reçus")).toMatchObject({ type: "naviguer", href: "/tresorerie/recus" });
  });

  it("politesse et capacités", () => {
    expect(t("bonjour")).toEqual({ type: "accueil", politesse: "bonjour" });
    expect(t("merci")).toEqual({ type: "accueil", politesse: "merci" });
    expect(t("tu sais faire quoi ?")).toEqual({ type: "accueil", politesse: "capacites" });
  });

  it("« comment … ? » reste de l'aide, pas une action", () => {
    expect(t("comment je fais une facture ?").type).toBe("aide");
  });
});
