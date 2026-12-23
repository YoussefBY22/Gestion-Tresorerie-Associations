import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, Gauge, PiggyBank, TrendingUp, Wallet } from "lucide-react";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import {
  BudgetPrevisionnelModel,
  FluxTresorerieModel,
  StrategieFinanciereModel,
} from "@/modules/tresorerie/models";
import {
  SECTIONS_BUDGET,
  moisDuMandat,
  soldeCumule,
  sousTotalSection,
  totalParSens,
  type CodeSectionBudget,
} from "@/modules/tresorerie/services/budget-previsionnel";
import {
  indicateursExercice,
  pointsFaibles,
  pointsForts,
  repartitionParCategorie,
  type PointMensuel,
} from "@/modules/tresorerie/services/tableau-bord";
import {
  QUOTA_CA_JE_DT,
  couvertureFondsDeRoulement,
  fondsDeRoulementCible,
  statutQuota,
} from "@/modules/tresorerie/services/strategie-financiere";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";
import { Repartition } from "@/components/ui/graphiques";
import { CourbeSolde } from "@/modules/tresorerie/components/graphiques-tresorerie";
import { Aide } from "@/components/ui/aide";
import { dt, dtArrondi } from "@/lib/montants";

export const dynamic = "force-dynamic";

function moisDe(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Toujours trois décimales : le même formateur que le reste de l'application. */
function formaterDT(n: number): string {
  return dt(n);
}

function formaterTaux(t: number | null): string {
  return t === null ? "—" : `${String(Math.round(t * 1000) / 10).replace(".", ",")} %`;
}

export default async function StatistiquesTresoreriePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");

  type MandatVue = { _id: Types.ObjectId; annee: string; debut: Date; fin: Date };
  type BudgetVue = {
    soldeInitial: number;
    lignes: { section: CodeSectionBudget; valeursMensuelles: number[] }[];
  };
  type StrategieVue = {
    nombreMoisChargesFixes: number;
    objectifs: {
      _id: Types.ObjectId;
      libelle: string;
      kpiAssocie?: string | null;
      cible?: string | null;
      echeance?: Date | null;
      statut: string;
      verrouille?: boolean | null;
      demandeSuppression?: {
        motif: string;
        statut: string;
        motifDecision?: string | null;
      } | null;
    }[];
  };

  let erreurDb: string | undefined;
  let mandat: MandatVue | null = null;
  let budget: BudgetVue | null = null;
  let strategie: StrategieVue | null = null;
  let flux: { type: "ENCAISSEMENT" | "DECAISSEMENT"; montant: number; date: Date; categorie: string }[] = [];

  try {
    await connectDb();
    const mandatDoc = await MandatModel.findOne({ statut: "ACTIF" }).lean();
    if (mandatDoc) {
      mandat = {
        _id: mandatDoc._id,
        annee: mandatDoc.annee,
        debut: new Date(mandatDoc.debut),
        fin: new Date(mandatDoc.fin),
      };

      budget = (await BudgetPrevisionnelModel.findOne({ mandat: mandat._id })
        .select("soldeInitial lignes.section lignes.valeursMensuelles")
        .lean()) as unknown as BudgetVue | null;

      strategie = (await StrategieFinanciereModel.findOne({
        mandat: mandat._id,
      }).lean()) as unknown as StrategieVue | null;

      flux = (
        await FluxTresorerieModel.find({ mandat: mandat._id })
          .select("type montant date categorie")
          .lean()
      ).map((f) => ({
        type: f.type as "ENCAISSEMENT" | "DECAISSEMENT",
        montant: f.montant,
        date: new Date(f.date),
        categorie: f.categorie,
      }));



    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  if (erreurDb) {
    return (
      <div>
        <AlerteDb erreur={erreurDb} />
      </div>
    );
  }
  if (!mandat) {
    return (
      <div>
        <PageHeader title="Statistiques" />
        <EmptyState icon={<Gauge size={28} />} title="Aucun mandat actif" />
      </div>
    );
  }
  if (!budget) {
    return (
      <div>
        <PageHeader title="Statistiques" />
        <EmptyState
          icon={<Gauge size={28} />}
          title="Aucun budget pour cet exercice"
          description="Les statistiques se calculent à partir du budget."
          action={
            <Link href="/tresorerie/budget">
              <Button size="sm">Préparer le budget</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const periodesMandat = moisDuMandat(mandat.debut, mandat.fin);
  const sectionsCalc = SECTIONS_BUDGET.map((s) => ({
    sens: s.sens,
    lignes: budget!.lignes.filter((l) => l.section === s.code),
  }));
  const recettesBudgetMois = totalParSens(sectionsCalc, "RECETTE", periodesMandat.length);
  const depensesBudgetMois = totalParSens(sectionsCalc, "DEPENSE", periodesMandat.length);
  const recettesReellesMois = periodesMandat.map((p) =>
    Math.round(
      flux.filter((f) => f.type === "ENCAISSEMENT" && moisDe(f.date) === p.cle).reduce((s, f) => s + f.montant, 0) * 1000
    ) / 1000
  );
  const depensesReellesMois = periodesMandat.map((p) =>
    Math.round(
      flux.filter((f) => f.type === "DECAISSEMENT" && moisDe(f.date) === p.cle).reduce((s, f) => s + f.montant, 0) * 1000
    ) / 1000
  );
  const bilanReelMois = recettesReellesMois.map((r, i) => Math.round((r - depensesReellesMois[i]) * 1000) / 1000);
  const soldeReelCumule = soldeCumule(budget.soldeInitial, bilanReelMois);
  const pointsMandat: PointMensuel[] = periodesMandat.map((p, i) => ({
    periode: p.libelle,
    soldeOuverture: i === 0 ? budget!.soldeInitial : soldeReelCumule[i - 1],
    soldeCloture: soldeReelCumule[i],
    recettesReelles: recettesReellesMois[i],
    depensesReelles: depensesReellesMois[i],
    recettesBudget: recettesBudgetMois[i],
    depensesBudget: depensesBudgetMois[i],
  }));
  const ind = indicateursExercice(pointsMandat);
  const repartitionRecettes = repartitionParCategorie(flux, "ENCAISSEMENT");
  const repartitionDepenses = repartitionParCategorie(flux, "DECAISSEMENT");
  const quota = statutQuota(ind.totalRecettesReelles, QUOTA_CA_JE_DT);

  const chargesFixesSection = SECTIONS_BUDGET.find((s) => s.code === "CHARGES_FIXES")!;
  const lignesChargesFixes = budget.lignes.filter((l) => l.section === chargesFixesSection.code);
  const sousTotalChargesFixes = sousTotalSection(
    { sens: "DEPENSE", lignes: lignesChargesFixes },
    periodesMandat.length
  );
  const chargesFixesMoyennesMensuelles =
    periodesMandat.length === 0
      ? 0
      : Math.round(
          (sousTotalChargesFixes.reduce((s, v) => s + v, 0) / periodesMandat.length) * 1000
        ) / 1000;

  const nombreMoisChargesFixes = strategie?.nombreMoisChargesFixes ?? 12;
  const cible = fondsDeRoulementCible(nombreMoisChargesFixes, chargesFixesMoyennesMensuelles);
  const couverture = couvertureFondsDeRoulement(ind.soldeCloture, cible);

  const forts = pointsForts(ind, null);
  const faibles = pointsFaibles(ind);


  return (
    <div>
      <PageHeader
        title="Statistiques"
        meta={`Exercice ${mandat.annee}`}
        aide="Calculées depuis le journal des opérations et le budget. Rien ne se saisit ici."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Solde actuel" value={formaterDT(ind.soldeCloture)} icon={<Wallet size={18} />} principale />
        <StatCard
          label="Valeur ajoutée de l'exercice"
          value={formaterDT(ind.valeurAjoutee)}
          alerte={ind.valeurAjoutee < 0}
        />
        <StatCard label="Taux de réalisation recettes" value={formaterTaux(ind.tauxRealisationRecettes)} />
        <StatCard
          label="Taux de charges"
          value={formaterTaux(ind.tauxDeCharges)}
          hint={
            ind.tauxDeCharges !== null && ind.tauxDeCharges >= 0.85
              ? "Proche du seuil critique de 100 %"
              : undefined
          }
          alerte={ind.tauxDeCharges !== null && ind.tauxDeCharges >= 0.85}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Évolution du solde de trésorerie</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Même courbe que la vue d'ensemble : largeur suivie, valeur au survol. */}
            <CourbeSolde
              points={periodesMandat
                .map((p, i) => ({ date: `${p.cle}-28`, solde: soldeReelCumule[i], cle: p.cle }))
                // Les mois à venir répétaient le dernier solde : une ligne plate
                // qui faisait croire à une stabilité qu'aucune donnée n'établit.
                .filter((p) => p.cle <= new Date().toISOString().slice(0, 7))
                .map(({ date, solde }) => ({ date, solde }))}
              hauteur={180}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Point bas {formaterDT(ind.soldeMinimum)} · {ind.periodesDeficitaires} mois
              déficitaire{ind.periodesDeficitaires > 1 ? "s" : ""} sur {periodesMandat.length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              Objectifs et fonds de roulement
              <Aide texte="Chiffre d'affaires encaissé face à l'objectif fixé dans la Stratégie financière, et réserve de trésorerie face aux charges fixes." />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span>Chiffre d&apos;affaires encaissé</span>
              <Badge variant={quota.atteint ? "success" : "warning"}>
                {formaterDT(quota.caReel)} / {formaterDT(quota.quota)}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Fonds de roulement cible ({nombreMoisChargesFixes} mois)</span>
              <span className="font-medium">{formaterDT(cible)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Couverture du fonds de roulement</span>
              <Badge variant={couverture !== null && couverture >= 1 ? "success" : "warning"}>
                {couverture === null ? "—" : `${String(Math.round(couverture * 100) / 100).replace(".", ",")}×`}
              </Badge>
            </div>
            {/* Le réglage de la marge de sécurité vit avec les objectifs,
                sur la Stratégie financière. */}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>D&apos;où vient l&apos;argent</CardTitle>
            <p className="text-xs text-muted-foreground">Recettes encaissées, par catégorie</p>
          </CardHeader>
          <CardContent>
            <Repartition
              donnees={repartitionRecettes.map((r) => ({ label: r.categorie, valeur: r.montant }))}
              couleur="var(--success)"
              format={dtArrondi}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Où va l&apos;argent</CardTitle>
            <p className="text-xs text-muted-foreground">Dépenses payées, par catégorie</p>
          </CardHeader>
          <CardContent>
            <Repartition
              donnees={repartitionDepenses.map((d) => ({ label: d.categorie, valeur: d.montant }))}
              couleur="var(--danger)"
              format={dtArrondi}
            />
          </CardContent>
        </Card>
      </div>

      {forts.length > 0 || faibles.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[
            { titre: "Points forts", items: forts, Icone: CheckCircle2, classe: "text-success", fond: "bg-success/10" },
            { titre: "Points de vigilance", items: faibles, Icone: AlertTriangle, classe: "text-warning", fond: "bg-warning/10" },
          ]
            .filter((b) => b.items.length > 0)
            .map(({ titre, items, Icone, classe, fond }) => (
              <Card key={titre}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full ${fond} ${classe}`}>
                      <Icone size={15} aria-hidden />
                    </span>
                    {titre}
                    <span className="text-sm font-normal text-muted-foreground">{items.length}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-border">
                    {items.map((p) => (
                      <li key={p.texte} className="flex items-start gap-2.5 py-2.5 text-sm first:pt-0 last:pb-0">
                        <Icone size={14} aria-hidden className={`mt-0.5 shrink-0 ${classe}`} />
                        <span>{p.texte}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
        </div>
      ) : null}

      {/*
        Le générateur de rapport, la comparaison des mandats, les objectifs
        et les recommandations ont rejoint la Documentation financière : on
        vient ici lire des indicateurs, on va là-bas produire et suivre des
        documents. Les mêler faisait une page qu'on parcourait sans savoir
        ce qu'on y cherchait.
      */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href="/tresorerie/documentation">
          <Button size="sm" variant="outline">Rapports</Button>
        </Link>
        <Link href="/tresorerie/documentation/strategie">
          <Button size="sm" variant="outline">Stratégie financière</Button>
        </Link>
        <Link href="/tresorerie/documentation/mandats">
          <Button size="sm" variant="outline">Comparaison des exercices</Button>
        </Link>
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <TrendingUp size={14} />
        <span>
          {ind.totalRecettesReelles === 0 && ind.totalDepensesReelles === 0
            ? "Aucun flux enregistré pour l'instant : les indicateurs se peupleront au fil des saisies."
            : `${flux.length} flux pris en compte sur l'exercice.`}
        </span>
        <PiggyBank size={14} className="ml-4" />
      </div>
    </div>
  );
}
