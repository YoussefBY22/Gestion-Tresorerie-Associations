import { redirect } from "next/navigation";
import type { Types } from "mongoose";
import { AlertTriangle, ArrowLeftRight, Banknote, ChevronRight, Coins, Paperclip, Trash2, Wallet } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import {
  BudgetPrevisionnelModel,
  FluxTresorerieModel,
  MouvementInterneModel,
  ReleveBancaireModel,
} from "@/modules/tresorerie/models";
import {
  LIBELLES_COMPTE,
  LIBELLES_SENS,
  SENS_MOUVEMENT,
  comptePourMode,
  feuilleDeCompte,
  type LigneJournal,
  soldeBancaireRetenu,
  soldesMensuels,
  type Compte,
  type FluxPourCaisse,
  type MouvementInterne,
  type SoldeBancaire,
} from "@/modules/tresorerie/services/caisse";
import {
  enregistrerMouvementInterne,
  genererRapportMensuel,
} from "@/modules/tresorerie/actions/fiscal";
import {
  enregistrerReleveBancaire,
  supprimerMouvementInterne,
  supprimerReleveBancaire,
} from "@/modules/tresorerie/actions/caisse";
import { FormulaireConfirme } from "@/components/ui/formulaire-confirme";
import { PageHeader } from "@/components/ui/page-header";
import { libelleMois } from "@/modules/tresorerie/services/fiscal";
import { ImportReleve } from "@/modules/tresorerie/components/import-releve";
import { DepotRapport } from "@/modules/tresorerie/components/depot-rapport";
import type { OperationBanque } from "@/modules/tresorerie/services/rapprochement";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";
import { nombreDT } from "@/lib/montants";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

function dt(montant: number): string {
  return nombreDT(montant);
}

function aujourdhuiISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function CaissePage({
  searchParams,
}: {
  searchParams: Promise<{ compte?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  const { compte: compteDemande } = await searchParams;
  const compte: Compte = compteDemande === "BANQUE" ? "BANQUE" : "CAISSE";

  let erreurDb: string | undefined;
  let lignes: ReturnType<typeof feuilleDeCompte>["lignes"] = [];
  // Pour le rapprochement par import de relevé (calculé dans le navigateur).
  let operationsBanque: OperationBanque[] = [];
  let categories: string[] = [];
  let soldes = { caisse: 0, banque: 0, total: 0 };
  let mensuels: ReturnType<typeof soldesMensuels> = [];
  let initialCompte = 0;
  let banque: SoldeBancaire = { valeur: 0, source: "CALCULE", ecart: null };
  let dernierReleve: {
    id: string;
    date: string;
    solde: number;
    reference: string;
    saisiParNom: string;
  } | null = null;
  let virements: {
    id: string;
    date: string;
    sens: string;
    montant: number;
    reference: string;
  }[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();

    if (mandat) {
      const [budget, fluxBruts, mouvementsBruts, releve] = await Promise.all([
        BudgetPrevisionnelModel.findOne({ mandat: mandat._id })
          .select("soldeInitial soldeInitialCaisse lignes.libelle")
          .lean(),
        FluxTresorerieModel.find({ mandat: mandat._id })
          .sort({ date: 1, createdAt: 1 })
          .lean(),
        MouvementInterneModel.find({ mandat: mandat._id })
          .sort({ date: 1, createdAt: 1 })
          .lean(),
        ReleveBancaireModel.findOne({ mandat: mandat._id })
          .sort({ date: -1, createdAt: -1 })
          .lean(),
      ]);

      if (releve) {
        dernierReleve = {
          id: String(releve._id),
          date: df.format(new Date(releve.date)),
          solde: releve.solde,
          reference: releve.reference ?? "",
          saisiParNom: releve.saisiParNom ?? "",
        };
      }
      virements = [...mouvementsBruts].reverse().map((m) => ({
        id: String(m._id),
        date: df.format(new Date(m.date)),
        sens: m.sens,
        montant: m.montant,
        reference: m.reference ?? "",
      }));

      const caisseInitiale = budget?.soldeInitialCaisse ?? 0;
      const initiaux = {
        caisse: caisseInitiale,
        banque: (budget?.soldeInitial ?? 0) - caisseInitiale,
      };
      initialCompte = compte === "CAISSE" ? initiaux.caisse : initiaux.banque;

      // Les flux antérieurs à l'ajout du champ `compte` n'en ont pas : on le
      // déduit alors du mode de paiement plutôt que de les ranger tous en banque.
      categories = [...new Set((budget?.lignes ?? []).map((l) => l.libelle).filter(Boolean) as string[])];
      const flux: FluxPourCaisse[] = fluxBruts.map((f) => ({
        type: f.type as "ENCAISSEMENT" | "DECAISSEMENT",
        compte: (f.compte as Compte) ?? comptePourMode(f.modePaiement),
        montant: f.montant,
        date: new Date(f.date),
        tiers: f.tiers,
        categorie: f.categorie,
        justificatifRef: f.justificatifRef,
        id: String(f._id),
        facture: f.facture ? String(f.facture) : null,
        piece: f.pieceFichierId ? `/api/tresorerie/flux/${String(f._id)}/piece` : null,
      }));
      operationsBanque = flux
        .filter((f) => f.compte === "BANQUE")
        .map((f) => ({
          id: f.id ?? "",
          date: f.date.toISOString().slice(0, 10),
          montant: f.montant,
          entree: f.type === "ENCAISSEMENT",
          tiers: f.tiers,
        }));
      const mouvements: MouvementInterne[] = mouvementsBruts.map((m) => ({
        sens: m.sens as MouvementInterne["sens"],
        montant: m.montant,
        date: new Date(m.date),
        reference: m.reference,
      }));

      lignes = feuilleDeCompte(compte, initialCompte, flux, mouvements).lignes;
      mensuels = soldesMensuels(initiaux, flux, mouvements);
      const dernier = mensuels.at(-1);
      const calcules = dernier
        ? { caisse: dernier.caisse, banque: dernier.banque }
        : initiaux;

      // Le solde bancaire retenu est celui du relevé dès qu'il en existe un ;
      // le total des avoirs suit, sinon il annoncerait de l'argent absent.
      banque = soldeBancaireRetenu(calcules.banque, releve);
      soldes = {
        caisse: calcules.caisse,
        banque: banque.valeur,
        total: Math.round((calcules.caisse + banque.valeur) * 1000) / 1000,
      };
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const sansJustificatif = lignes.filter((l) => l.sansJustificatif).length;

  const aujourdhui = aujourdhuiISO();

  return (
    <div>
      <PageHeader
        title="Caisse et banque"
        aide="Un virement entre la caisse et la banque n'est ni une recette ni une dépense."
        actions={
          peutEcrire && !erreurDb ? (
            <>
              {mensuels.length ? (
                <BoutonPanneau libelle="Rapport financier" titre="Rapport financier" variante="outline">
                  {/* Un mois, ou plusieurs regroupés (un trimestre calme tient
                      en un seul rapport), avec un titre libre. */}
                  <form action={genererRapportMensuel} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-sm">
                        Du mois
                        <select name="mois" defaultValue={mensuels.at(-1)?.mois} className="mt-1 h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
                          {mensuels.map((m) => (
                            <option key={m.mois} value={m.mois}>{libelleMois(m.mois)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm">
                        Au mois
                        <select name="moisFin" defaultValue={mensuels.at(-1)?.mois} className="mt-1 h-9 w-full rounded-md border border-border bg-card px-2 text-sm">
                          {mensuels.map((m) => (
                            <option key={m.mois} value={m.mois}>{libelleMois(m.mois)}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block text-sm">
                      Titre <span className="text-muted-foreground">(facultatif)</span>
                      <input name="titre" maxLength={120} placeholder="Rapport financier du 1er trimestre" className="mt-1 h-9 w-full rounded-md border border-border bg-card px-3 text-sm" />
                    </label>
                    <Button type="submit" className="w-full">Générer le rapport</Button>
                    <p className="text-xs text-muted-foreground">Le PDF est rangé dans Documents, avec sa version Word à retoucher.</p>
                  </form>
                  <div className="mt-6 border-t border-border pt-4">
                    <h3 className="mb-2 text-sm font-semibold">Ou déposer un rapport déjà rédigé</h3>
                    <DepotRapport mois={mensuels.map((m) => ({ valeur: m.mois, libelle: libelleMois(m.mois) }))} />
                  </div>
                </BoutonPanneau>
              ) : null}
              <BoutonPanneau libelle="Importer un relevé" titre="Rapprochement bancaire" variante="outline">
                <ImportReleve operations={operationsBanque} categories={categories} />
              </BoutonPanneau>
              <BoutonPanneau libelle="Saisir un relevé" titre="Relevé bancaire" variante="outline">
                <form action={enregistrerReleveBancaire} className="space-y-3">
                      <p className="text-sm text-muted-foreground">
                        Écritures :{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {dt(
                            banque.ecart === null
                              ? soldes.banque
                              : soldes.banque - banque.ecart
                          )}{" "}
                          DT
                        </span>
                      </p>
                      <label className="block text-sm">
                        Solde du relevé (DT)
                        <Input
                          name="solde"
                          type="number"
                          step="0.001"
                          required
                          defaultValue={
                            banque.ecart === null
                              ? soldes.banque
                              : soldes.banque - banque.ecart
                          }
                          className="mt-1"
                        />
                      </label>
                      <label className="block text-sm">
                        Date du relevé
                        <Input name="date" type="date" required defaultValue={aujourdhui} className="mt-1" />
                      </label>
                      <label className="block text-sm">
                        Référence
                        <Input
                          name="reference"
                          placeholder="N° de relevé"
                          className="mt-1"
                        />
                      </label>
                      <Button type="submit" size="sm" className="w-full">
                        Enregistrer le relevé
                      </Button>
                    </form>

                    {dernierReleve ? (
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                        <span className="text-muted-foreground">
                          Dernier relevé : {dt(dernierReleve.solde)} DT au{" "}
                          {dernierReleve.date}
                          {dernierReleve.reference
                            ? ` · ${dernierReleve.reference}`
                            : ""}
                        </span>
                        <FormulaireConfirme
                          action={supprimerReleveBancaire}
                          message={`Supprimer le relevé du ${dernierReleve.date} (${dt(dernierReleve.solde)} DT) ?\n\nLe relevé précédent reprendra la main, ou le calcul s'il n'y en a pas.`}
                        >
                          <input
                            type="hidden"
                            name="releveId"
                            value={dernierReleve.id}
                          />
                          <button
                            type="submit"
                            title="Supprimer ce relevé"
                            aria-label="Supprimer le dernier relevé"
                            className="rounded p-1 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </FormulaireConfirme>
                      </div>
                    ) : null}
              </BoutonPanneau>
              <BoutonPanneau libelle="Retrait ou versement">
                <form
                      action={enregistrerMouvementInterne}
                      className="space-y-3"
                    >
                      <p className="text-sm text-muted-foreground">
                        Disponible en caisse :{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {dt(soldes.caisse)} DT
                        </span>
                      </p>
                      <label className="block text-sm">
                        Sens
                        <select
                          name="sens"
                          className="mt-1 h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                        >
                          {SENS_MOUVEMENT.map((s) => (
                            <option key={s} value={s}>
                              {LIBELLES_SENS[s]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        Montant
                        <Input
                          name="montant"
                          type="number"
                          step="0.001"
                          min="0.001"
                          max={soldes.caisse > 0 ? soldes.caisse : undefined}
                          required
                          className="mt-1"
                        />
                      </label>
                      <label className="block text-sm">
                        Date
                        <Input name="date" type="date" required defaultValue={aujourdhui} className="mt-1" />
                      </label>
                      <label className="block text-sm">
                        Référence
                        <Input
                          name="reference"
                          placeholder="N° de bordereau"
                          className="mt-1"
                        />
                      </label>
                      <Button type="submit" className="w-full">
                        Enregistrer
                      </Button>
                    </form>

                    {virements.length > 0 ? (
                      <ul className="mt-3 space-y-1 border-t border-border pt-3 text-xs">
                        {virements.slice(0, 6).map((v) => (
                          <li
                            key={v.id}
                            className="group flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-muted-foreground">
                              {v.date} · {v.sens === "RETRAIT" ? "Retrait" : "Versement"}{" "}
                              {dt(v.montant)} DT
                            </span>
                            <FormulaireConfirme
                              action={supprimerMouvementInterne}
                              message={`Supprimer ce virement (${dt(v.montant)} DT du ${v.date}) ?\n\nIl part à la corbeille de la trésorerie et reste restaurable 30 jours.`}
                            >
                              <input
                                type="hidden"
                                name="mouvementId"
                                value={v.id}
                              />
                              <button
                                type="submit"
                                title="Supprimer ce virement"
                                aria-label={`Supprimer le virement du ${v.date}`}
                                className="rounded p-1 text-muted-foreground opacity-40 transition-opacity hover:bg-danger/10 hover:text-danger group-hover:opacity-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </FormulaireConfirme>
                          </li>
                        ))}
                      </ul>
                    ) : null}
              </BoutonPanneau>
            </>
          ) : undefined
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Solde caisse"
              value={`${dt(soldes.caisse)} DT`}
              icon={<Coins className="h-5 w-5" />}
            />
            <StatCard
              label="Solde bancaire"
              value={`${dt(soldes.banque)} DT`}
              hint={
                banque.source === "RELEVE"
                  ? `Relevé du ${dernierReleve?.date}${
                      banque.ecart
                        ? ` · écart de ${dt(banque.ecart)} DT avec les écritures`
                        : " · concorde avec les écritures"
                    }`
                  : "Calculé : aucun relevé saisi"
              }
              icon={<Banknote className="h-5 w-5" />}
              alerte={banque.source === "RELEVE" && Boolean(banque.ecart)}
            />
            <StatCard
              label="Trésorerie totale"
              value={`${dt(soldes.total)} DT`}
              hint="Caisse et banque"
              icon={<Wallet className="h-5 w-5" />}
              principale
            />
            <StatCard
              label="Sans justificatif"
              value={sansJustificatif}
              hint={
                sansJustificatif
                  ? "Bloque la clôture mensuelle"
                  : "Toutes les pièces sont là"
              }
              icon={<AlertTriangle className="h-5 w-5" />}
              alerte={sansJustificatif > 0}
              href="/tresorerie/flux?piece=manquante"
            />
          </div>

          <div>
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-3">
                    <span>Feuille — {LIBELLES_COMPTE[compte]}</span>
                    <span className="flex gap-1">
                      {(["CAISSE", "BANQUE"] as Compte[]).map((c) => (
                        <a
                          key={c}
                          href={`/tresorerie/caisse?compte=${c}`}
                          className={`rounded-md px-3 py-1 text-xs font-medium ${
                            c === compte
                              ? "bg-primary text-primary-foreground"
                              : "border border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {LIBELLES_COMPTE[c]}
                        </a>
                      ))}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {lignes.length === 0 ? (
                    <EmptyState
                      title="Aucune opération"
                      description="Les encaissements et décaissements de ce compte apparaîtront ici, dans l'ordre chronologique."
                    />
                  ) : (
                    <FeuilleParMois lignes={lignes} soldeInitial={initialCompte} />
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Soldes mensuels</CardTitle>
                </CardHeader>
                <CardContent>
                  {mensuels.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Aucun mouvement enregistré sur le mandat.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs text-muted-foreground">
                            <th className="py-2">Mois</th>
                            <th className="py-2 text-right">Entrées</th>
                            <th className="py-2 text-right">Sorties</th>
                            <th className="py-2 text-right">Caisse</th>
                            <th className="py-2 text-right">Banque</th>
                            <th className="py-2 text-right">Total</th>
                            {peutEcrire ? <th className="py-2" /> : null}
                          </tr>
                        </thead>
                        <tbody>
                          {mensuels.map((m) => (
                            <tr
                              key={m.mois}
                              className="border-b border-border last:border-0"
                            >
                              <td className="py-2 first-letter:uppercase">{new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric" }).format(new Date(`${m.mois}-15`))}</td>
                              <td className="py-2 text-right text-success">
                                {m.entrees ? dt(m.entrees) : "—"}
                              </td>
                              <td className="py-2 text-right text-danger">
                                {m.sorties ? dt(m.sorties) : "—"}
                              </td>
                              <td className="py-2 text-right">{dt(m.caisse)}</td>
                              <td className="py-2 text-right">{dt(m.banque)}</td>
                              <td className="py-2 text-right font-medium">
                                {dt(m.total)}
                              </td>
                              {peutEcrire ? (
                                <td className="py-2 pl-3 text-right">
                                  <form action={genererRapportMensuel}>
                                    <input
                                      type="hidden"
                                      name="mois"
                                      value={m.mois}
                                    />
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      type="submit"
                                    >
                                      Rapport
                                    </Button>
                                  </form>
                                </td>
                              ) : null}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

          </div>
        </>
      )}
    </div>
  );
}

/**
 * Feuille de compte, mois par mois.
 *
 * Une ligne par opération, dans l'ordre chronologique, avec le solde après
 * chacune — c'est le PV de caisse de l'audit. Regroupée par mois repliables
 * (le dernier ouvert) : sur un exercice entier, une seule table de plusieurs
 * centaines de lignes ne se parcourait plus. Les entrées sont en vert, les
 * sorties en rouge, et chaque référence mène à sa pièce.
 */
function FeuilleParMois({
  lignes,
  soldeInitial,
}: {
  lignes: LigneJournal[];
  soldeInitial: number;
}) {
  const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
  const fmtJour = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" });
  const mois = new Map<string, LigneJournal[]>();
  for (const l of lignes) {
    const cle = `${l.date.getFullYear()}-${String(l.date.getMonth() + 1).padStart(2, "0")}`;
    mois.set(cle, [...(mois.get(cle) ?? []), l]);
  }
  const groupes = [...mois.entries()];

  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between px-1 text-[13px] text-muted-foreground">
        <span>Solde initial</span>
        <span className="font-medium tabular-nums text-foreground">{dt(soldeInitial)}</span>
      </p>
      {groupes.map(([cle, ls], i) => {
        const entrees = ls.reduce((s, l) => s + l.credit, 0);
        const sorties = ls.reduce((s, l) => s + l.debit, 0);
        const fin = ls[ls.length - 1].soldeCourant;
        const libelle = fmtMois.format(ls[0].date);
        return (
          <details
            key={cle}
            open={i === groupes.length - 1}
            className="group overflow-hidden rounded-lg border border-border"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 bg-muted/40 px-3 py-2 text-sm hover:bg-muted/70">
              <ChevronRight
                size={14}
                aria-hidden
                className="shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
              />
              <span className="font-medium first-letter:uppercase">{libelle}</span>
              <span className="text-xs text-muted-foreground">{ls.length} opération{ls.length > 1 ? "s" : ""}</span>
              <span className="ml-auto flex flex-wrap items-baseline gap-x-4 text-xs tabular-nums">
                <span className="text-success">+{dt(entrees)}</span>
                <span className="text-danger">{"\u2212"}{dt(sorties)}</span>
                <span className={`font-semibold ${fin < 0 ? "text-danger" : "text-foreground"}`}>{dt(fin)}</span>
              </span>
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="h-8 border-y border-border text-left text-xs text-muted-foreground">
                    <th className="w-20 px-3 font-medium">Date</th>
                    <th className="px-3 font-medium">Libellé</th>
                    <th className="w-36 px-3 font-medium">Pièce</th>
                    <th className="w-32 px-3 text-right font-medium">Entrée</th>
                    <th className="w-32 px-3 text-right font-medium">Sortie</th>
                    <th className="w-36 px-3 text-right font-medium">Solde</th>
                  </tr>
                </thead>
                <tbody>
                  {ls.map((l, j) => (
                    <tr key={j} className="h-10 border-b border-border/60 last:border-0 hover:bg-muted/40">
                      <td className="whitespace-nowrap px-3 text-[13px] tabular-nums text-muted-foreground">
                        {fmtJour.format(l.date)}
                      </td>
                      <td className="max-w-0 px-3">
                        <span className="flex min-w-0 items-center gap-2">
                          {l.interne ? (
                            <ArrowLeftRight size={13} className="shrink-0 text-muted-foreground" aria-label="Mouvement interne" />
                          ) : null}
                          <span className="truncate" title={l.libelle}>
                            {l.libelle}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 text-xs">
                        {l.lien ? (
                          <a
                            href={l.lien.href}
                            title={l.lien.titre}
                            {...(l.lien.externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                            className="inline-flex max-w-full items-center gap-1 truncate text-primary hover:underline"
                          >
                            <Paperclip size={12} aria-hidden className="shrink-0" />
                            <span className="truncate">{l.reference || "Voir"}</span>
                          </a>
                        ) : l.sansJustificatif ? (
                          <span className="inline-flex items-center gap-1 text-warning">
                            <AlertTriangle size={12} aria-hidden /> Manquante
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{l.reference || "—"}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 text-right tabular-nums text-success">
                        {l.credit ? `+${dt(l.credit)}` : ""}
                      </td>
                      <td className="whitespace-nowrap px-3 text-right tabular-nums text-danger">
                        {l.debit ? `\u2212${dt(l.debit)}` : ""}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 text-right font-medium tabular-nums ${
                          l.soldeCourant < 0 ? "text-danger" : ""
                        }`}
                      >
                        {dt(l.soldeCourant)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </div>
  );
}
