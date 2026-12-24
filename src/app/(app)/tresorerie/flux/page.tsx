import { redirect } from "next/navigation";
import type { Types } from "mongoose";
import { TriangleAlert } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { MandatModel } from "@/modules/core/models";
import {
  BudgetPrevisionnelModel,
  FluxTresorerieModel,
  TYPES_FLUX,
  MODES_PAIEMENT,
  PLAFOND_ESPECES_DT,
} from "@/modules/tresorerie/models";
import { comptePourMode } from "@/modules/tresorerie/services/caisse";
import { compterDepassementsEspeces } from "@/modules/tresorerie/services/conformite-especes";
import {
  TableauFlux,
  type FluxVue,
} from "@/modules/tresorerie/components/tableau-flux";
import { NouvelleOperation } from "@/modules/tresorerie/components/nouvelle-operation";
import { PageHeader } from "@/components/ui/page-header";
import { propositionsRecurrentes } from "@/modules/tresorerie/services/recurrentes";
import { OperationsRecurrentes } from "@/modules/tresorerie/components/operations-recurrentes";
import { AlerteDb } from "@/components/ui/alerte-db";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function FluxPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; piece?: string }>;
}) {
  const { q, piece } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let flux: FluxVue[] = [];
  let categories: string[] = [];

  try {
    await connectDb();
    const mandatActif: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();
    if (mandatActif) {
      const bruts = await FluxTresorerieModel.find({ mandat: mandatActif._id })
        .sort({ date: -1 })
        .lean();
      flux = bruts.map((f) => ({
        id: String(f._id),
        type: f.type,
        montant: f.montant,
        date: df.format(new Date(f.date)),
        dateISO: new Date(f.date).toISOString().slice(0, 10),
        tiers: f.tiers,
        modePaiement: f.modePaiement ?? "ESPECES",
        categorie: f.categorie,
        compte: f.compte ?? comptePourMode(f.modePaiement),
        justificatifRef: f.justificatifRef ?? "",
        pieceUrl: f.pieceFichierId ? `/api/tresorerie/flux/${String(f._id)}/piece` : null,
        notes: f.notes ?? "",
      }));
      const budget = await BudgetPrevisionnelModel.findOne({ mandat: mandatActif._id })
        .select("lignes.libelle")
        .lean();
      categories = budget?.lignes.map((l) => l.libelle) ?? [];
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  // Loyer, assurance, abonnement… : proposés plutôt que ressaisis.
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const recurrentes = propositionsRecurrentes(
    flux.map((f) => ({
      tiers: f.tiers,
      categorie: f.categorie,
      montant: f.montant,
      type: f.type,
      date: f.dateISO,
      compte: f.compte,
      modePaiement: f.modePaiement,
    })),
    aujourdhui
  ).filter((p) => categories.includes(p.categorie));

  const horsPlafond = compterDepassementsEspeces(
    flux.map((f) => ({
      type: f.type === "DECAISSEMENT" ? "DECAISSEMENT" : "ENCAISSEMENT",
      modePaiement: f.modePaiement,
      montant: f.montant,
    }))
  );

  return (
    <div>
      <PageHeader
        title="Opérations"
        meta={`${flux.length} opération${flux.length > 1 ? "s" : ""}`}
        aide={`Au-delà de ${PLAFOND_ESPECES_DT} DT, un paiement en espèces est signalé, jamais refusé.`}
        actions={
          peutEcrire ? (
            <NouvelleOperation
              categories={categories}
              typesFlux={TYPES_FLUX}
              modesPaiement={MODES_PAIEMENT}
            />
          ) : undefined
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <div className="space-y-4">
          {horsPlafond > 0 ? (
            <div
              role="alert"
              title="Le décret-loi n° 2011-88 impose le chèque ou le virement au-delà de ce montant. Corrigez le mode de paiement si le règlement est passé par la banque ; sinon, joignez la pièce et expliquez le dépassement au rapport financier."
              className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
            >
              <TriangleAlert size={15} className="shrink-0" aria-hidden />
              {horsPlafond} paiement{horsPlafond > 1 ? "s" : ""} en espèces au-delà de{" "}
              {PLAFOND_ESPECES_DT} DT
            </div>
          ) : null}
          {peutEcrire ? <OperationsRecurrentes propositions={recurrentes} mois={aujourdhui.slice(0, 7)} /> : null}
          <TableauFlux
            recherche={q}
            filtresInitiaux={piece !== undefined ? { piece } : undefined}
            flux={flux}
            categories={categories}
            typesFlux={TYPES_FLUX}
            modesPaiement={MODES_PAIEMENT}
            peutEcrire={peutEcrire}
          />
        </div>
      )}
    </div>
  );
}
