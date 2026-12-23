import { redirect } from "next/navigation";
import { Archive } from "lucide-react";
import type { Types } from "mongoose";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import {
  ChequeOuDetteModel,
  LIBELLES_STATUT_CHEQUE_DETTE,
  LIBELLES_TYPE_CHEQUE_DETTE,
  STATUTS_CHEQUE_DETTE,
  TYPES_CHEQUE_DETTE,
} from "@/modules/tresorerie/models";
import { enregistrerChequeOuDette } from "@/modules/tresorerie/actions/registres";
import {
  ListeChequesDettes,
  type LigneChequeDette,
} from "@/modules/tresorerie/components/liste-cheques-dettes";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ, Liste } from "@/components/ui/champ";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function RegistreChequesDettesPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let lignes: LigneChequeDette[] = [];

  try {
    await connectDb();
    const mandat: { _id: Types.ObjectId } | null = await MandatModel.findOne({
      statut: "ACTIF",
    })
      .select("_id")
      .lean();

    if (mandat) {
      lignes = (
        await ChequeOuDetteModel.find({ mandat: mandat._id })
          .sort({ dateEmission: -1 })
          .lean()
      ).map((c) => ({
        id: String(c._id),
        type: c.type,
        tiers: c.tiers,
        montant: c.montant,
        dateEmission: df.format(new Date(c.dateEmission)),
        dateEmissionISO: new Date(c.dateEmission).toISOString().slice(0, 10),
        dateEcheance: c.dateEcheance
          ? df.format(new Date(c.dateEcheance))
          : "",
        dateEcheanceISO: c.dateEcheance
          ? new Date(c.dateEcheance).toISOString().slice(0, 10)
          : "",
        statut: c.statut,
        reference: c.reference ?? "",
        pieces: (c.justificatifs ?? []).map((j) => ({
          id: String(j._id),
          nom: j.nomFichier ?? "Pièce",
          libelle: j.libelle ?? "",
        })),
      }));
    }
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const enCours = lignes.filter((l) => l.statut === "EN_COURS");

  const aujourdhui = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Registre des chèques et dettes"
        meta={lignes.length ? `${enCours.length} en cours sur ${lignes.length}` : undefined}
        aide="Chèques émis ou reçus en circulation, dettes et pénalités en cours."
        retour={{ href: "/tresorerie/registres", libelle: "Registres" }}
        actions={
          peutEcrire ? (
            <BoutonPanneau libelle="Nouvelle ligne" titre="Nouveau chèque ou dette" ancre="nouveau">
              <form action={enregistrerChequeOuDette} className="space-y-4">
                <Champ libelle="Type">
                  <Liste name="type">
                    {TYPES_CHEQUE_DETTE.map((t) => (
                      <option key={t} value={t}>
                        {LIBELLES_TYPE_CHEQUE_DETTE[t]}
                      </option>
                    ))}
                  </Liste>
                </Champ>
                <Champ libelle="Tiers">
                  <Input name="tiers" required minLength={2} />
                </Champ>
                <Champ libelle="Montant (DT)">
                  <Input name="montant" type="number" min={0.01} step="0.001" required className="tabular-nums" />
                </Champ>
                <div className="grid grid-cols-2 gap-3">
                  <Champ libelle="Émission">
                    <Input name="dateEmission" type="date" required defaultValue={aujourdhui} />
                  </Champ>
                  <Champ libelle="Échéance" facultatif>
                    <Input name="dateEcheance" type="date" />
                  </Champ>
                </div>
                <Champ libelle="Référence" facultatif aide="Numéro du chèque, de la convention…">
                  <Input name="reference" />
                </Champ>
                <Button type="submit" className="w-full">
                  Enregistrer
                </Button>
              </form>
            </BoutonPanneau>
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : lignes.length === 0 ? (
        <EmptyState icon={<Archive size={28} />} title="Aucun chèque ni dette enregistré" />
      ) : (
        <ListeChequesDettes
          lignes={lignes}
          peutEcrire={peutEcrire}
          options={{
            types: TYPES_CHEQUE_DETTE,
            libellesType: LIBELLES_TYPE_CHEQUE_DETTE,
            statuts: STATUTS_CHEQUE_DETTE,
            libellesStatut: LIBELLES_STATUT_CHEQUE_DETTE,
          }}
        />
      )}
    </div>
  );
}
