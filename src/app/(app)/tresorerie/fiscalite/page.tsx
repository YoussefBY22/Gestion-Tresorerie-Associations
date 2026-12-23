import { redirect } from "next/navigation";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { MandatModel } from "@/modules/core/models";
import {
  ObligationFiscaleModel,
  DeclarationFiscaleModel,
  TYPES_IMPOT,
  PERIODICITES,
  LIBELLES_TYPE_IMPOT,
  LIBELLES_PERIODICITE,
} from "@/modules/tresorerie/models";
import {
  creerObligation,
  deposerDeclaration,
} from "@/modules/tresorerie/actions/tresorerie";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ, Liste } from "@/components/ui/champ";
import { EmptyState } from "@/components/ui/empty-state";
import {
  TableauDeclarationsDeposees,
  type LigneDeclarationDeposee,
} from "@/modules/tresorerie/components/tableau-declarations-deposees";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
const JOUR_MS = 86_400_000;

export default async function FiscalitePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let obligations: {
    _id: unknown;
    type: string;
    libelle: string;
    periodicite: string;
    prochaineEcheance: Date;
  }[] = [];
  let declarations: {
    _id: unknown;
    periode: string;
    montant?: number | null;
    depotLe?: Date | null;
    preuveRef?: string | null;
    obligation: { libelle: string } | null;
  }[] = [];

  try {
    await connectDb();
    obligations = (await ObligationFiscaleModel.find({ active: true })
      .sort({ prochaineEcheance: 1 })
      .lean()) as unknown as typeof obligations;
    const mandatActif: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();
    if (mandatActif) {
      declarations = (await DeclarationFiscaleModel.find({ mandat: mandatActif._id })
        .sort({ depotLe: -1 })
        .limit(30)
        .populate("obligation", "libelle")
        .lean()) as unknown as typeof declarations;
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const maintenant = new Date().getTime();

  const lignesDeposees: LigneDeclarationDeposee[] = declarations.map((d) => ({
    id: String(d._id),
    obligation: d.obligation?.libelle ?? "—",
    periode: d.periode,
    montant: d.montant ?? null,
    depot: d.depotLe ? df.format(new Date(d.depotLe)) : "—",
    depotISO: d.depotLe ? new Date(d.depotLe).toISOString() : "",
    preuve: d.preuveRef ?? "",
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Échéances"
        aide="TVA, IS et retenue à la source. Une alerte, avec e-mail au trésorier, part 7 jours avant chaque échéance."
        actions={
          peutEcrire ? (
            <BoutonPanneau libelle="Nouvelle obligation" ancre="nouveau">
              <form action={creerObligation} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Champ libelle="Impôt">
                    <Liste name="type">
                      {TYPES_IMPOT.map((t) => (
                        <option key={t} value={t}>
                          {LIBELLES_TYPE_IMPOT[t]}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                  <Champ libelle="Périodicité">
                    <Liste name="periodicite">
                      {PERIODICITES.map((v) => (
                        <option key={v} value={v}>
                          {LIBELLES_PERIODICITE[v]}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                </div>
                <Champ libelle="Libellé">
                  <Input name="libelle" required placeholder="Déclaration TVA" />
                </Champ>
                <Champ libelle="Prochaine échéance">
                  <Input name="prochaineEcheance" type="date" required />
                </Champ>
                <Button type="submit" className="w-full">
                  Ajouter à l&apos;échéancier
                </Button>
              </form>
            </BoutonPanneau>
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <>
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            {obligations.length === 0 ? (
              <EmptyState title="Aucune obligation" description="Ajoutez la TVA, la retenue à la source ou l'IS à l'échéancier." />
            ) : (
              <ul className="divide-y divide-border">
                {obligations.map((o) => {
                  const delta = new Date(o.prochaineEcheance).getTime() - maintenant;
                  const etat =
                    delta < 0
                      ? { libelle: "Échue", classe: "text-danger" }
                      : delta <= 7 * JOUR_MS
                        ? { libelle: "Dans 7 jours ou moins", classe: "text-warning" }
                        : { libelle: "À venir", classe: "text-muted-foreground" };
                  return (
                    <li key={String(o._id)} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{o.libelle}</p>
                          <p className="text-xs text-muted-foreground">
                            {LIBELLES_TYPE_IMPOT[o.type as keyof typeof LIBELLES_TYPE_IMPOT] ?? o.type} ·{" "}
                            {LIBELLES_PERIODICITE[o.periodicite as keyof typeof LIBELLES_PERIODICITE] ?? o.periodicite}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="whitespace-nowrap text-sm tabular-nums">
                            {df.format(new Date(o.prochaineEcheance))}
                          </p>
                          <p className={`text-xs ${etat.classe}`}>{etat.libelle}</p>
                        </div>
                      </div>
                      {peutEcrire ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                            Enregistrer le dépôt
                          </summary>
                          <form
                            action={deposerDeclaration.bind(null, String(o._id))}
                            className="mt-2 flex flex-wrap items-center gap-2"
                            title="L'échéancier avance automatiquement selon la périodicité."
                          >
                            <Input
                              name="periode"
                              required
                              placeholder="Période (2026-06)"
                              aria-label="Période déclarée"
                              className="h-8 w-36 font-mono text-xs"
                            />
                            <Input
                              name="montant"
                              type="number"
                              min={0}
                              step="0.001"
                              placeholder="Montant (DT)"
                              aria-label="Montant déclaré"
                              className="h-8 w-32 text-right text-xs tabular-nums"
                            />
                            <Input
                              name="preuveRef"
                              required
                              placeholder="Référence ou lien du dépôt"
                              aria-label="Preuve de dépôt"
                              className="h-8 min-w-48 flex-1 text-xs"
                            />
                            <Button size="sm" type="submit" variant="outline" className="h-8 text-xs">
                              Enregistrer
                            </Button>
                          </form>
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold">Déclarations déposées</h2>
            <TableauDeclarationsDeposees lignes={lignesDeposees} />
          </section>
        </>
      )}
    </div>
  );
}
