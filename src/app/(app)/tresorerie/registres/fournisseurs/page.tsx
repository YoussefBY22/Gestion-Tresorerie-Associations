import { redirect } from "next/navigation";
import { Building2 } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { exigerModuleActif } from "@/lib/autorisation";
import { FournisseurModel, FactureFournisseurModel } from "@/modules/tresorerie/models";
import { creerFournisseur } from "@/modules/tresorerie/actions/registres";
import {
  ListeFournisseurs,
  type LigneFournisseur,
} from "@/modules/tresorerie/components/liste-fournisseurs";
import { PageHeader } from "@/components/ui/page-header";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ } from "@/components/ui/champ";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/**
 * Registre des fournisseurs — répond au constat d'audit sur la vérification
 * de la matricule fiscale non formalisée avant tout engagement.
 */
export default async function RegistreFournisseursPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  await exigerModuleActif("tresorerie");
  const peutEcrire = can(session.user.roles, "tresorerie", "ecrire");

  let erreurDb: string | undefined;
  let lignes: LigneFournisseur[] = [];

  try {
    await connectDb();
    const fournisseurs = await FournisseurModel.find().sort({ nom: 1 }).lean();
    const dernieres = await FactureFournisseurModel.aggregate([
      {
        $group: {
          _id: "$fournisseur",
          derniere: { $max: "$date" },
          total: { $sum: 1 },
        },
      },
    ]);
    const facturesParNom = new Map(
      dernieres.map((d: { _id: string; derniere: Date; total: number }) => [
        d._id,
        d,
      ])
    );

    lignes = fournisseurs.map((f) => {
      const factures = facturesParNom.get(f.nom);
      return {
        id: String(f._id),
        nom: f.nom,
        adresse: f.adresse ?? "",
        matriculeFiscal: f.matriculeFiscal ?? "",
        verifie: Boolean(f.verifie),
        naturePrestation: f.naturePrestation ?? "",
        evaluation: f.evaluation ?? null,
        derniereCollaboration: factures?.derniere
          ? df.format(new Date(factures.derniere))
          : "—",
        // Sert à prévenir avant de cliquer : une fiche qui a déjà engagé la
        // structure ne se supprime pas, et le dire après coup serait tardif.
        nbFactures: factures?.total ?? 0,
        pieces: (f.justificatifs ?? []).map((j) => ({
          id: String(j._id),
          nom: j.nomFichier ?? "Pièce",
          libelle: j.libelle ?? "",
        })),
      };
    });
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <PageHeader
        title="Registre des fournisseurs"
        meta={lignes.length ? `${lignes.length} fournisseur${lignes.length > 1 ? "s" : ""}` : undefined}
        aide="Vérifiez le matricule fiscal avant tout engagement."
        retour={{ href: "/tresorerie/registres", libelle: "Registres" }}
        actions={
          peutEcrire ? (
            <BoutonPanneau libelle="Nouveau fournisseur" ancre="nouveau">
              <form action={creerFournisseur} className="space-y-4">
                <Champ libelle="Nom">
                  <Input name="nom" required minLength={2} />
                </Champ>
                <Champ libelle="Matricule fiscal" facultatif>
                  <Input name="matriculeFiscal" className="font-mono" />
                </Champ>
                <Champ libelle="Nature de la prestation" facultatif>
                  <Input name="naturePrestation" />
                </Champ>
                <Champ libelle="Adresse" facultatif>
                  <Input name="adresse" />
                </Champ>
                <Button type="submit" className="w-full">
                  Ajouter le fournisseur
                </Button>
              </form>
            </BoutonPanneau>
          ) : null
        }
      />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : lignes.length === 0 ? (
        <EmptyState icon={<Building2 size={28} />} title="Aucun fournisseur enregistré" />
      ) : (
        <ListeFournisseurs lignes={lignes} peutEcrire={peutEcrire} />
      )}
    </div>
  );
}
