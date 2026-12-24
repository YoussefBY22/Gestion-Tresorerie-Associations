import Link from "next/link";
import type { Types } from "mongoose";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  Plus,
  Wallet,
} from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { dt, dtArrondi, dtSigne, partiesMontant, pourcentSigne } from "@/lib/montants";
import { cn } from "@/lib/utils";
import { MandatModel } from "@/modules/core/models";
import {
  BudgetPrevisionnelModel,
  AvoirModel,
  FactureModel,
  FluxTresorerieModel,
  MouvementInterneModel,
  ReleveBancaireModel,
} from "@/modules/tresorerie/models";
import {
  comptePourMode,
  soldeBancaireRetenu,
  soldesParCompte,
  type Compte,
  type FluxPourCaisse,
  type MouvementInterne,
} from "@/modules/tresorerie/services/caisse";
import { realiseParLigne, fluxSansJustificatif } from "@/modules/tresorerie/services/finances";
import { SENS_SECTION_BUDGET } from "@/modules/tresorerie/services/budget-previsionnel";
import {
  facturesAEncaisser,
  fluxParMois,
  serieSolde,
  variationDepuis,
  type FactureAEncaisser,
} from "@/modules/tresorerie/services/vue-ensemble";
import {
  BarresFlux,
  CourbeSolde,
} from "@/modules/tresorerie/components/graphiques-tresorerie";
import { PageHeader } from "@/components/ui/page-header";
import { FiltresVueEnsemble } from "@/modules/tresorerie/components/filtres-vue-ensemble";
import { Button } from "@/components/ui/button";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

/**
 * Vue d'ensemble — le tableau de bord de la trésorerie.
 *
 * Il en existait deux, qui se recoupaient : un accueil léger ici, et un
 * « Dashboard financier » sous /tresorerie qui seul connaissait le vrai
 * solde. Ils n'en font plus qu'un, et c'est celui-ci.
 *
 * Ce qu'il montre, dans l'ordre où on le regarde :
 *   1. **le solde**, en grand, avec sa courbe et le seuil d'alerte ;
 *   2. le mois en cours, et **ce qui demande une action** ;
 *   3. les factures à encaisser, les entrées et sorties par mois, le budget.
 *
 * Le solde affiché est **le même** que celui de la page Caisse et banque :
 * même fonction, même règle (le relevé bancaire l'emporte dès qu'il existe).
 */

const DATE_COURTE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const DATE_JOUR = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return (mots[0]?.[0] ?? "?").concat(mots[1]?.[0] ?? "").toUpperCase();
}

function Carte({
  className,
  children,
  repere,
}: {
  className?: string;
  children: React.ReactNode;
  /** Repère de la visite guidée. */
  repere?: string;
}) {
  return (
    <section data-tour={repere} className={cn("rounded-xl border border-border bg-card p-5", className)}>
      {children}
    </section>
  );
}

function EnteteCarte({
  titre,
  sousTitre,
  lien,
}: {
  titre: string;
  sousTitre?: React.ReactNode;
  lien?: { href: string; libelle: string };
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-medium">{titre}</h2>
        {sousTitre ? (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{sousTitre}</p>
        ) : null}
      </div>
      {lien ? (
        <Link
          href={lien.href}
          className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {lien.libelle}
          <ArrowRight size={12} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

export default async function VueEnsemblePage({
  searchParams,
}: {
  searchParams: Promise<{ exercice?: string; du?: string; au?: string }>;
}) {
  const filtres = await searchParams;
  const session = await auth();
  const peutEcrire = can(session?.user?.roles, "tresorerie", "ecrire");
  const aujourdhui = new Date();

  type Donnees = {
    mandat: { id: string; annee: string; debut: Date; fin: Date; actif: boolean };
    exercices: { id: string; annee: string; actif: boolean }[];
    /** Fenêtre affichée : l'exercice entier ou la période choisie. */
    fenetre: { debut: Date; fin: Date; filtree: boolean };
    aBudget: boolean;
    seuil: number | null;
    soldes: { caisse: number; banque: number; total: number };
    sourceBanque: "RELEVE" | "CALCULE";
    serie: { date: string; solde: number }[];
    variation: ReturnType<typeof variationDepuis>;
    mois: { mois: string; entrees: number; sorties: number }[];
    moisCourant: string;
    sansPiece: number;
    factures: FactureAEncaisser[];
    budget: { categorie: string; prevu: number; realise: number }[];
  };

  let erreurDb: string | undefined;
  let d: Donnees | null = null;
  let sansExercice = false;

  try {
    await connectDb();
    // L'exercice affiché : l'actif, ou celui choisi dans les filtres (pour
    // cette page seulement — le reste de l'application reste sur l'actif).
    const exercices = (await MandatModel.find().select("_id annee statut debut").sort({ debut: -1 }).lean()).map((m) => ({
      id: String(m._id),
      annee: m.annee,
      actif: m.statut === "ACTIF",
    }));
    const choisi = filtres.exercice && /^[a-f\d]{24}$/i.test(filtres.exercice) ? filtres.exercice : null;
    const mandat: { _id: Types.ObjectId; annee: string; debut: Date; fin: Date; statut?: string } | null =
      (choisi ? await MandatModel.findById(choisi).select("_id annee debut fin statut").lean() : null) ??
      (await MandatModel.findOne({ statut: "ACTIF" }).select("_id annee debut fin statut").lean());

    if (!mandat) {
      sansExercice = true;
    } else {
      const [budget, fluxBruts, mouvementsBruts, releve, facturesBrutes] = await Promise.all([
        BudgetPrevisionnelModel.findOne({ mandat: mandat._id })
          .select("soldeInitial soldeInitialCaisse seuilTresorerieMin lignes")
          .lean(),
        FluxTresorerieModel.find({ mandat: mandat._id })
          .select("type montant date compte modePaiement tiers categorie justificatifRef")
          .lean(),
        MouvementInterneModel.find({ mandat: mandat._id }).select("sens montant date").lean(),
        ReleveBancaireModel.findOne({ mandat: mandat._id })
          .sort({ date: -1, createdAt: -1 })
          .select("solde")
          .lean(),
        FactureModel.find({ mandat: mandat._id, statut: "EMISE" })
          .select("numero montantHT tauxTVA timbreFiscal statut echeance projet")
          .populate<{ projet: { nom: string; client?: { organisation?: string } } | null }>({
            path: "projet",
            select: "nom client",
            populate: { path: "client", select: "organisation" },
          })
          .lean(),
      ]);
      // Avoirs des factures en attente : une facture entièrement créditée
      // n'est plus à encaisser, une facture en partie créditée l'est moins.
      const avoirsParFacture = new Map<string, number>();
      for (const a of await AvoirModel.find({ facture: { $in: facturesBrutes.map((f) => f._id) } })
        .select("facture montantHT")
        .lean()) {
        avoirsParFacture.set(String(a.facture), (avoirsParFacture.get(String(a.facture)) ?? 0) + a.montantHT);
      }

      const flux: FluxPourCaisse[] = fluxBruts.map((f) => ({
        type: f.type as "ENCAISSEMENT" | "DECAISSEMENT",
        compte: (f.compte as Compte) ?? comptePourMode(f.modePaiement),
        montant: f.montant,
        date: new Date(f.date),
        tiers: f.tiers ?? "",
        categorie: f.categorie ?? "",
        justificatifRef: f.justificatifRef,
      }));
      const mouvements: MouvementInterne[] = mouvementsBruts.map((m) => ({
        sens: m.sens as "RETRAIT" | "VERSEMENT",
        montant: m.montant,
        date: new Date(m.date),
      }));

      // Sans budget, pas de solde d'ouverture : on part de zéro, et la carte
      // le dit plutôt que d'afficher un solde qui aurait l'air vrai.
      const caisseInitiale = budget?.soldeInitialCaisse ?? 0;
      const initiaux = {
        caisse: caisseInitiale,
        banque: (budget?.soldeInitial ?? 0) - caisseInitiale,
      };
      // Fenêtre : l'exercice jusqu'à aujourd'hui, ou la période demandée.
      const lireJour = (v?: string, finDeJour = false) => {
        if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
        const j = new Date(`${v}T${finDeJour ? "23:59:59" : "00:00:00"}`);
        return Number.isNaN(j.getTime()) ? null : j;
      };
      const du = lireJour(filtres.du);
      const au = lireJour(filtres.au, true);
      const debutExercice = new Date(mandat.debut);
      const finExercice = new Date(mandat.fin);
      const debut = du && du > debutExercice ? du : debutExercice;
      let finFenetre = aujourdhui < finExercice ? aujourdhui : finExercice;
      if (au && au < finFenetre) finFenetre = au;
      if (finFenetre < debut) finFenetre = debut;
      const filtree = Boolean(du || au);
      const dansFenetre = <T extends { date: Date }>(x: T) => x.date >= debut && x.date <= finFenetre;

      // Le solde est celui de la fin de la fenêtre ; le relevé ne fait foi que
      // pour aujourd'hui (une période passée se lit au journal).
      const calcules = soldesParCompte(initiaux, flux, mouvements, finFenetre);
      const aJour = !au && mandat.statut === "ACTIF";
      const banque = aJour ? soldeBancaireRetenu(calcules.banque, releve) : { valeur: calcules.banque, source: "CALCULE" as const };

      const joursFenetre = (finFenetre.getTime() - debut.getTime()) / 86_400_000;
      const serie = serieSolde(initiaux, flux, mouvements, debut, finFenetre, joursFenetre > 120 ? 7 : joursFenetre > 35 ? 2 : 1);
      const finMoisPrecedent = new Date(finFenetre.getFullYear(), finFenetre.getMonth(), 0);
      const fluxFenetre = flux.filter(dansFenetre);

      const lignesBudget = (budget?.lignes ?? [])
        .filter((l) => l.section in SENS_SECTION_BUDGET)
        .map((l) => ({
          categorie: l.libelle,
          type:
            SENS_SECTION_BUDGET[l.section as keyof typeof SENS_SECTION_BUDGET] === "RECETTE"
              ? ("PRODUIT" as const)
              : ("CHARGE" as const),
          // Le prévu des seuls mois de la fenêtre (le budget est mensuel).
          prevu: (l.valeursMensuelles ?? []).reduce((s: number, v: number, i: number) => {
            const mois = new Date(debutExercice.getFullYear(), debutExercice.getMonth() + i, 15);
            const dedans = mois >= new Date(debut.getFullYear(), debut.getMonth(), 1) && mois <= new Date(finFenetre.getFullYear(), finFenetre.getMonth() + 1, 0);
            return dedans ? s + v : s;
          }, 0),
        }));

      d = {
        mandat: { id: String(mandat._id), annee: mandat.annee, debut: debutExercice, fin: finExercice, actif: mandat.statut === "ACTIF" },
        exercices,
        fenetre: { debut, fin: finFenetre, filtree },
        aBudget: Boolean(budget),
        seuil: budget?.seuilTresorerieMin ?? null,
        soldes: {
          caisse: calcules.caisse,
          banque: banque.valeur,
          total: Math.round((calcules.caisse + banque.valeur) * 1000) / 1000,
        },
        sourceBanque: banque.source,
        serie: serie.map((p) => ({ date: p.date.toISOString(), solde: p.solde })),
        variation: variationDepuis(serie, finMoisPrecedent),
        mois: fluxParMois(flux, debut, finFenetre),
        moisCourant: `${finFenetre.getFullYear()}-${String(finFenetre.getMonth() + 1).padStart(2, "0")}`,
        sansPiece: fluxSansJustificatif(fluxFenetre),
        factures: facturesAEncaisser(
          facturesBrutes.map((f) => ({
            id: String(f._id),
            numero: f.numero,
            client: f.projet?.client?.organisation ?? f.projet?.nom ?? "Client",
            montantHT: f.montantHT,
            tauxTVA: f.tauxTVA ?? 0,
            timbreFiscal: f.timbreFiscal,
            avoirsHT: avoirsParFacture.get(String(f._id)) ?? 0,
            statut: f.statut,
            echeance: new Date(f.echeance),
          })),
          aujourdhui
        ),
        budget: realiseParLigne(lignesBudget, fluxFenetre)
          .filter((l) => l.type === "CHARGE" && l.prevu > 0)
          .map((l) => ({ categorie: l.categorie, prevu: l.prevu, realise: l.realise }))
          .sort((a, b) => b.realise / b.prevu - a.realise / a.prevu)
          .slice(0, 5),
      };
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const actions = peutEcrire ? (
    <>
      <Link href="/tresorerie/factures#nouvelle">
        <Button variant="outline" size="sm">
          Nouvelle facture
        </Button>
      </Link>
      <Link href="/tresorerie/flux#saisir">
        <Button size="sm">
          <Plus size={14} aria-hidden /> Nouvelle opération
        </Button>
      </Link>
    </>
  ) : undefined;

  if (erreurDb) {
    return (
      <div>
        <PageHeader title="Vue d'ensemble" />
        <AlerteDb erreur={erreurDb} />
      </div>
    );
  }

  if (sansExercice || !d) {
    return (
      <div>
        <PageHeader title="Vue d'ensemble" />
        <EmptyState
          icon={<Wallet size={28} />}
          title="Aucun exercice actif"
          description="Ouvrez un exercice pour commencer à saisir."
          action={
            <Link href="/admin/mandats">
              <Button size="sm">Ouvrir un exercice</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const { entier, decimales } = partiesMontant(d.soldes.total);
  const sousLeSeuil = d.seuil != null && d.soldes.total < d.seuil;
  const enRetard = d.factures.filter((f) => f.joursRetard > 0);
  // Une période choisie : la carte montre ses totaux, pas un seul mois.
  const moisEnCours = d.fenetre.filtree
    ? { entrees: d.mois.reduce((s, m) => s + m.entrees, 0), sorties: d.mois.reduce((s, m) => s + m.sorties, 0) }
    : d.mois.find((m) => m.mois === d.moisCourant) ?? {
    entrees: 0,
    sorties: 0,
  };
  const maxMois = Math.max(moisEnCours.entrees, moisEnCours.sorties, 1);
  const totalEntrees = d.mois.reduce((s, m) => s + m.entrees, 0);
  const totalSorties = d.mois.reduce((s, m) => s + m.sorties, 0);
  const netMoyen = d.mois.length ? (totalEntrees - totalSorties) / d.mois.length : 0;
  const totalAEncaisser = d.factures.reduce((s, f) => s + f.montantTTC, 0);

  // Une caisse ne peut pas être négative : on n'a pas sorti d'un tiroir plus
  // qu'il ne contenait. Si le calcul le dit, une saisie manque ou est fausse.
  const caisseNegative = d.soldes.caisse < 0;

  const aTraiter = [
    caisseNegative
      ? {
          libelle: "Caisse en négatif",
          valeur: dtArrondi(d.soldes.caisse),
          href: "/tresorerie/caisse",
          grave: true,
        }
      : null,
    sousLeSeuil
      ? {
          libelle: "Solde sous le seuil d'alerte",
          valeur: dt(d.soldes.total - (d.seuil ?? 0)),
          href: "/tresorerie/caisse",
          grave: true,
        }
      : null,
    enRetard.length
      ? {
          libelle: enRetard.length > 1 ? "Factures en retard" : "Facture en retard",
          valeur: String(enRetard.length),
          href: "/tresorerie/factures?statut=RETARD",
          grave: true,
        }
      : null,
    d.sansPiece
      ? {
          libelle: d.sansPiece > 1 ? "Opérations sans pièce" : "Opération sans pièce",
          valeur: String(d.sansPiece),
          href: "/tresorerie/flux?piece=manquante",
          grave: false,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div>
      <PageHeader title="Vue d'ensemble" meta={`Exercice ${d.mandat.annee}`} actions={actions} />
      <div className="-mt-2 mb-4 flex flex-wrap items-center gap-3">
        <FiltresVueEnsemble
          // Recréé à chaque adresse : la période affichée suit toujours l'URL.
          key={`${d.mandat.id}|${filtres.du ?? ""}|${filtres.au ?? ""}`}
          exercices={d.exercices}
          exercice={d.mandat.id}
          du={filtres.du}
          au={filtres.au}
          aujourdhui={aujourdhui.toLocaleDateString("sv-SE", { timeZone: "Africa/Tunis" })}
        />
        {!d.mandat.actif ? (
          <p className="text-[13px] text-muted-foreground">
            Consultation seule : le reste de l&apos;application reste sur l&apos;exercice en cours.{" "}
            <Link href="/" className="text-primary hover:underline">
              Revenir à l&apos;exercice en cours
            </Link>
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* ---------- Solde ---------- */}
        <Carte className="lg:col-span-2" repere="chiffre-cle">
          <div className="mb-1 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div>
              <h2 className="text-sm font-medium">Solde de trésorerie</h2>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                Caisse{" "}
                <span className={cn(caisseNegative && "font-medium text-danger")}>
                  {dt(d.soldes.caisse)}
                </span>{" "}
                · Banque {dt(d.soldes.banque)}
                {d.sourceBanque === "RELEVE" ? " (relevé)" : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded bg-primary" aria-hidden />
                Solde
              </span>
              {d.seuil != null ? (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-0 w-3 border-t border-dashed border-muted-foreground"
                    aria-hidden
                  />
                  Seuil
                </span>
              ) : null}
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p
              className={cn(
                "whitespace-nowrap text-4xl font-semibold tracking-tight tabular-nums",
                sousLeSeuil && "text-danger"
              )}
            >
              {entier}
              <span className="text-muted-foreground/70">{decimales}</span>
              <span className="ml-1.5 text-xl font-medium text-muted-foreground">DT</span>
            </p>
            {d.variation && d.variation.valeur !== 0 ? (
              <p className="flex items-center gap-2 text-xs">
                {d.variation.pourcentage != null ? (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-medium tabular-nums",
                      d.variation.valeur > 0
                        ? "bg-success/10 text-success"
                        : "bg-danger/10 text-danger"
                    )}
                  >
                    {pourcentSigne(d.variation.pourcentage)}
                  </span>
                ) : null}
                <span className="text-muted-foreground tabular-nums">
                  {dtSigne(d.variation.valeur)} ce mois-ci
                </span>
              </p>
            ) : null}
          </div>

          {d.aBudget ? (
            <CourbeSolde points={d.serie} seuil={d.seuil} />
          ) : (
            <div className="flex h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-center">
              <p className="text-sm text-muted-foreground">Solde d&apos;ouverture non défini</p>
              {peutEcrire ? (
                <Link href="/tresorerie/budget">
                  <Button size="sm" variant="outline">
                    Préparer le budget
                  </Button>
                </Link>
              ) : null}
            </div>
          )}
        </Carte>

        {/* ---------- Colonne de droite ---------- */}
        <div className="grid gap-4">
          <Carte>
            <EnteteCarte
              titre={d.fenetre.filtree ? "Sur la période" : "Ce mois-ci"}
              sousTitre={
                d.fenetre.filtree
                  ? `du ${DATE_JOUR.format(d.fenetre.debut)} au ${DATE_JOUR.format(d.fenetre.fin)}`
                  : new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(d.fenetre.fin)
              }
            />
            <dl className="space-y-3 text-sm">
              {[
                { libelle: "Entrées", valeur: moisEnCours.entrees, classe: "bg-success" },
                {
                  libelle: "Sorties",
                  valeur: moisEnCours.sorties,
                  classe: "bg-muted-foreground/45",
                },
              ].map((l) => (
                <div key={l.libelle}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">{l.libelle}</dt>
                    <dd className="whitespace-nowrap font-medium tabular-nums">{dt(l.valeur)}</dd>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", l.classe)}
                      style={{ width: `${(l.valeur / maxMois) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-2 border-t border-border pt-3">
                <dt className="text-muted-foreground">Net</dt>
                <dd
                  className={cn(
                    "whitespace-nowrap font-semibold tabular-nums",
                    moisEnCours.entrees - moisEnCours.sorties < 0 && "text-danger"
                  )}
                >
                  {dtSigne(moisEnCours.entrees - moisEnCours.sorties)}
                </dd>
              </div>
            </dl>
          </Carte>

          <Carte>
            <EnteteCarte titre="À traiter" />
            {aTraiter.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 size={16} className="text-success" aria-hidden />
                Rien en attente
              </p>
            ) : (
              <ul className="-mx-2 space-y-px">
                {aTraiter.map((t) => (
                  <li key={t.libelle}>
                    <Link
                      href={t.href}
                      className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted"
                    >
                      {t.grave ? (
                        <AlertTriangle size={15} className="shrink-0 text-danger" aria-hidden />
                      ) : (
                        <FileWarning size={15} className="shrink-0 text-warning" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1 truncate">{t.libelle}</span>
                      <span className="shrink-0 font-medium tabular-nums">{t.valeur}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
        </div>

        {/* ---------- Factures à encaisser ---------- */}
        <Carte>
          <EnteteCarte
            titre="Factures à encaisser"
            sousTitre={
              d.factures.length
                ? `${dtArrondi(totalAEncaisser)} sur ${d.factures.length} facture${d.factures.length > 1 ? "s" : ""}`
                : undefined
            }
            lien={{ href: "/tresorerie/factures?statut=EMISE", libelle: "Tout voir" }}
          />
          {d.factures.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucune facture en attente
            </p>
          ) : (
            <ul className="-mx-2 space-y-px">
              {d.factures.slice(0, 5).map((f) => (
                <li key={f.id}>
                  <Link
                    href={`/tresorerie/factures?statut=&q=${encodeURIComponent(f.numero)}`}
                    className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-muted"
                  >
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-medium text-muted-foreground"
                  >
                    {initiales(f.client)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm" title={f.client}>
                      {f.client}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{f.numero}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="whitespace-nowrap text-sm font-medium tabular-nums">
                      {dtArrondi(f.montantTTC)}
                    </p>
                    <p
                      className={cn(
                        "text-xs tabular-nums",
                        f.joursRetard > 0 ? "text-danger" : "text-muted-foreground"
                      )}
                    >
                      {f.joursRetard > 0
                        ? `${f.joursRetard} j de retard`
                        : DATE_COURTE.format(f.echeance)}
                    </p>
                  </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Carte>

        {/* ---------- Entrées et sorties ---------- */}
        <Carte>
          <EnteteCarte
            titre="Entrées et sorties"
            lien={{ href: "/tresorerie/flux", libelle: "Opérations" }}
          />
          <dl className="mb-3 grid grid-cols-3 gap-2">
            {[
              { libelle: "Entrées", valeur: dtArrondi(totalEntrees) },
              { libelle: "Sorties", valeur: dtArrondi(totalSorties) },
              {
                libelle: "Net / mois",
                valeur: `${netMoyen > 0 ? "+" : netMoyen < 0 ? "\u2212" : ""}${dtArrondi(Math.abs(netMoyen))}`,
              },
            ].map((k) => (
              <div key={k.libelle} className="min-w-0">
                <dt className="truncate text-xs text-muted-foreground">{k.libelle}</dt>
                <dd className="whitespace-nowrap text-sm font-medium tabular-nums">{k.valeur}</dd>
              </div>
            ))}
          </dl>
          <BarresFlux mois={d.mois} moisCourant={d.moisCourant} hauteur={170} />
        </Carte>

        {/* ---------- Budget ---------- */}
        <Carte>
          <EnteteCarte
            titre="Budget des charges"
            sousTitre={d.budget.length ? "Consommé sur prévu" : undefined}
            lien={{ href: "/tresorerie/budget", libelle: "Budget" }}
          />
          {d.budget.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-sm text-muted-foreground">Aucun poste de charge</p>
              {peutEcrire ? (
                <Link href="/tresorerie/budget">
                  <Button size="sm" variant="outline">
                    Préparer le budget
                  </Button>
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="space-y-3.5">
              {d.budget.map((l) => {
                const part = l.realise / l.prevu;
                return (
                  <li key={l.categorie}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">{l.categorie}</span>
                      <span
                        className={cn(
                          "shrink-0 text-xs tabular-nums",
                          part > 1 ? "font-medium text-danger" : "text-muted-foreground"
                        )}
                      >
                        {Math.round(part * 100)} %
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          part > 1 ? "bg-danger" : part > 0.85 ? "bg-warning" : "bg-primary"
                        )}
                        style={{ width: `${Math.min(100, part * 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Carte>
      </div>
    </div>
  );
}
