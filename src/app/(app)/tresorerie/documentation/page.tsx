import { redirect } from "next/navigation";
import type { Types } from "mongoose";
import { ChevronRight, FileText, FolderOpen, ListChecks } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import { DocumentModel } from "@/modules/documents/models";
import { CATALOGUE_DOCUMENTS } from "@/modules/documents/catalogue";
import { LIBELLES_CATEGORIE_DOCUMENT } from "@/modules/documents/constantes";
import { moisDuMandat } from "@/modules/tresorerie/services/budget-previsionnel";
import {
  compterParCategorie,
  modelesJamaisEmis,
  rapportsParMois,
  type DocumentEmis,
} from "@/modules/tresorerie/services/documentation";
import { genererRapportSynthese } from "@/modules/tresorerie/actions/tableau-bord";
import { PageHeader } from "@/components/ui/page-header";
import { Onglets, ONGLETS_RAPPORTS } from "@/components/ui/onglets";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ, Liste } from "@/components/ui/champ";
import { Aide } from "@/components/ui/aide";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { AlerteDb } from "@/components/ui/alerte-db";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/** Modèles du catalogue portés par la trésorerie et réellement disponibles. */
const CATALOGUE_TRESORERIE = CATALOGUE_DOCUMENTS.filter(
  (m) => m.module === "tresorerie" && m.disponible
).map((m) => ({ code: m.code, libelle: m.libelle }));

export default async function DocumentationTresoreriePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let annee = "";
  let periodes: { cle: string; libelle: string }[] = [];
  let documents: DocumentEmis[] = [];
  let rapports: { id: string; reference: string; emisLe: Date }[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId; annee: string; debut: Date; fin: Date } | null =
      await MandatModel.findOne({ statut: "ACTIF" }).lean();

    if (mandat) {
      annee = mandat.annee;
      periodes = moisDuMandat(new Date(mandat.debut), new Date(mandat.fin));

      const codes = CATALOGUE_TRESORERIE.map((m) => m.code);
      const emis = await DocumentModel.find({
        mandat: mandat._id,
        modele: { $in: codes },
        statut: { $ne: "ANNULE" },
      })
        .select("_id reference modele categorie emisLe")
        .sort({ emisLe: -1 })
        .lean();

      documents = emis.map((d) => ({
        modele: d.modele,
        categorie: d.categorie,
        emisLe: new Date(d.emisLe),
      }));
      rapports = emis
        .filter((d) => d.modele === "RAPPORT_SYNTHESE_TRESORERIE")
        .slice(0, 8)
        .map((d) => ({
          id: String(d._id),
          reference: d.reference,
          emisLe: new Date(d.emisLe),
        }));

    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const parCategorie = compterParCategorie(documents);
  const serieRapports = rapportsParMois(
    documents.filter((d) => d.categorie === "RAPPORT"),
    periodes
  );
  const manquants = modelesJamaisEmis(CATALOGUE_TRESORERIE, documents);
  const moisAvecRapport = serieRapports.filter((m) => m.total > 0).length;

  return (
    <div>
      <PageHeader
        title="Rapports"
        meta={`Exercice ${annee}`}
        actions={
          peutEcrire && periodes.length > 0 ? (
            <BoutonPanneau libelle="Générer un rapport" titre="Rapport de synthèse" ancre="generer">
              <form action={genererRapportSynthese} className="space-y-4">
                <p className="text-[13px] text-muted-foreground">
                  Un mois, plusieurs mois consécutifs ou l&apos;exercice entier.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Champ libelle="Du mois">
                    <Liste name="moisDebut" required>
                      {periodes.map((p) => (
                        <option key={p.cle} value={p.cle}>
                          {p.libelle}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                  <Champ libelle="Au mois">
                    <Liste name="moisFin" required defaultValue={periodes[periodes.length - 1]?.cle}>
                      {periodes.map((p) => (
                        <option key={p.cle} value={p.cle}>
                          {p.libelle}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                </div>
                <Button type="submit" className="w-full">
                  Générer le rapport
                </Button>
              </form>
            </BoutonPanneau>
          ) : null
        }
      />
      <Onglets onglets={ONGLETS_RAPPORTS} />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Mois couverts par un rapport"
              value={`${moisAvecRapport} / ${periodes.length}`}
              hint={moisAvecRapport < periodes.length ? "Détail mois par mois ci-dessous" : "Tous couverts"}
              icon={<FileText size={18} />}
              principale
            />
            <StatCard
              label="Pièces émises"
              value={documents.length}
              hint="Hors pièces annulées"
              icon={<FolderOpen size={18} />}
            />
            <StatCard
              label="Modèles jamais utilisés"
              value={manquants.length}
              hint={`Sur ${CATALOGUE_TRESORERIE.length} du catalogue`}
              icon={<ListChecks size={18} />}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Rapports mois par mois</CardTitle>
              </CardHeader>
              <CardContent>
                {periodes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun exercice actif</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {serieRapports.map((m) => (
                      <li key={m.mois} className="flex items-center gap-3">
                        <span className="w-32 shrink-0 text-muted-foreground">{m.libelle}</span>
                        <span
                          className={`h-1.5 rounded-full ${m.total > 0 ? "bg-success" : "bg-muted"}`}
                          style={{ width: `${Math.max(8, m.total * 24)}px` }}
                          aria-hidden
                        />
                        <span className="tabular-nums text-muted-foreground">{m.total || "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Rapports générés</CardTitle>
                </CardHeader>
                <CardContent>
                  {rapports.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucun rapport pour l&apos;instant</p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {rapports.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 py-1.5">
                          <a
                            href={`/api/documents/${r.id}/fichier`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-xs text-primary hover:underline"
                          >
                            {r.reference}
                          </a>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {df.format(r.emisLe)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Pièces par catégorie</CardTitle>
                </CardHeader>
                <CardContent>
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucune pièce émise</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm">
                      {Object.entries(parCategorie)
                        .sort((a, b) => b[1] - a[1])
                        .map(([categorie, total]) => (
                          <li key={categorie} className="flex items-center justify-between gap-2">
                            <span>
                              {LIBELLES_CATEGORIE_DOCUMENT[
                                categorie as keyof typeof LIBELLES_CATEGORIE_DOCUMENT
                              ] ?? categorie}
                            </span>
                            <span className="font-medium tabular-nums">{total}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {manquants.length > 0 ? (
            <details className="group mt-6 rounded-xl border border-border bg-card">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-medium">
                <ChevronRight size={16} className="text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                Modèles jamais utilisés ({manquants.length})
                <Aide texte="Un modèle jamais émis n'est pas forcément un oubli : on ne reçoit pas de don tous les ans. C'est une liste à regarder, pas une liste de fautes." />
              </summary>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1 px-5 pb-4 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
                {manquants.map((m) => (
                  <li key={m.code} className="truncate">
                    {m.libelle}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
