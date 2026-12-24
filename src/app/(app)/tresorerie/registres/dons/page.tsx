import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Gift } from "lucide-react";
import { cinManquante } from "@/modules/tresorerie/services/donateurs";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import {
  DonModel,
  LIBELLES_NATURE_DON,
  LIBELLES_ORIGINE_DON,
  LIBELLES_PROVENANCE_DON,
  NATURES_DON,
  ORIGINES_DON,
  PROVENANCES_DON,
} from "@/modules/tresorerie/models";
import { enregistrerDon } from "@/modules/tresorerie/actions/registres";
import {
  ListeDons,
  type LigneDon,
} from "@/modules/tresorerie/components/liste-dons";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ, Liste } from "@/components/ui/champ";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/**
 * Registre des aides, dons, donations et legs — décret-loi 2011-88. Le CIN
 * du donateur doit figurer sur le reçu ; c'est ce que l'audit relevait
 * comme manquant.
 */
export default async function RegistreDonsPage({
  searchParams,
}: {
  searchParams: Promise<{ cin?: string }>;
}) {
  const { cin } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let lignes: LigneDon[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();

    if (mandat) {
      lignes = (
        await DonModel.find({ mandat: mandat._id }).sort({ date: -1 }).lean()
      ).map((d) => ({
        id: String(d._id),
        donateur: d.donateur,
        cin: d.cin ?? "",
        nature: d.nature,
        montant: d.montant ?? null,
        descriptionNature: d.descriptionNature ?? "",
        origine: d.origine,
        provenance: d.provenance,
        date: df.format(new Date(d.date)),
        dateISO: new Date(d.date).toISOString().slice(0, 10),
        objet: d.objet ?? "",
        pieces: (d.justificatifs ?? []).map((j) => ({
          id: String(j._id),
          nom: j.nomFichier ?? "Pièce",
          libelle: j.libelle ?? "",
        })),
      }));
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const sansCin = lignes.filter((l) => cinManquante(l)).length;

  const aujourdhui = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Registre des aides, dons, donations et legs"
        meta={lignes.length ? `${lignes.length} don${lignes.length > 1 ? "s" : ""}` : undefined}
        aide="Aides, dons et legs, en numéraire ou en nature, d'origine publique ou privée."
        retour={{ href: "/tresorerie/registres", libelle: "Registres" }}
        actions={
          peutEcrire ? (
            <BoutonPanneau libelle="Nouveau don" ancre="nouveau">
              <form action={enregistrerDon} className="space-y-4">
                <Champ libelle="Donateur">
                  <Input name="donateur" required minLength={2} />
                </Champ>
                <Champ
                  libelle="CIN"
                  facultatif
                  aide="Obligatoire pour un don en numéraire d'une personne physique : le reçu doit la porter (décret-loi 2011-88)."
                >
                  <Input name="cin" inputMode="numeric" />
                </Champ>
                <div className="grid grid-cols-2 gap-3">
                  <Champ libelle="Nature">
                    <Liste name="nature">
                      {NATURES_DON.map((n) => (
                        <option key={n} value={n}>
                          {LIBELLES_NATURE_DON[n]}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                  <Champ libelle="Date">
                    <Input name="date" type="date" required defaultValue={aujourdhui} />
                  </Champ>
                </div>
                <Champ libelle="Montant (DT)" aide="Pour un don en numéraire.">
                  <Input name="montant" type="number" min={0} step="0.001" className="tabular-nums" />
                </Champ>
                <Champ libelle="Description du bien" facultatif aide="Pour un don en nature.">
                  <Input name="descriptionNature" />
                </Champ>
                <div className="grid grid-cols-2 gap-3">
                  <Champ libelle="Origine">
                    <Liste name="origine">
                      {ORIGINES_DON.map((o) => (
                        <option key={o} value={o}>
                          {LIBELLES_ORIGINE_DON[o]}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                  <Champ libelle="Provenance">
                    <Liste name="provenance">
                      {PROVENANCES_DON.map((v) => (
                        <option key={v} value={v}>
                          {LIBELLES_PROVENANCE_DON[v]}
                        </option>
                      ))}
                    </Liste>
                  </Champ>
                </div>
                <Champ libelle="Objet" facultatif>
                  <Input name="objet" />
                </Champ>
                <Button type="submit" className="w-full">
                  Enregistrer le don
                </Button>
              </form>
            </BoutonPanneau>
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <div className="space-y-3">
          {sansCin > 0 ? (
            <Link
              href="/tresorerie/registres/dons?cin=manquante"
              className="flex items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px] transition-colors hover:bg-warning/20"
              title="Le reçu d'un don en numéraire doit porter la CIN du donateur (décret-loi 2011-88)."
            >
              <span>
                {sansCin} don{sansCin > 1 ? "s" : ""} en numéraire sans CIN
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-medium">
                Compléter <ChevronRight size={14} aria-hidden />
              </span>
            </Link>
          ) : null}
          {lignes.length === 0 ? (
            <EmptyState icon={<Gift size={28} />} title="Aucun don enregistré" />
          ) : (
            <ListeDons
              lignes={lignes}
              filtresInitiaux={cin !== undefined ? { cin } : undefined}
              peutEcrire={peutEcrire}
              options={{
                natures: NATURES_DON,
                libellesNature: LIBELLES_NATURE_DON,
                origines: ORIGINES_DON,
                libellesOrigine: LIBELLES_ORIGINE_DON,
                provenances: PROVENANCES_DON,
                libellesProvenance: LIBELLES_PROVENANCE_DON,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
