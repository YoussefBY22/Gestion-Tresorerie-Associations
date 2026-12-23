import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { connectDb } from "@/lib/db";
import { UtilisateurModel } from "@/modules/core/models";
import { rolesAttribuables } from "@/modules/core/rbac";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Aide } from "@/components/ui/aide";
import {
  FormulaireCodesSecours,
  FormulaireMotDePasse,
} from "@/modules/core/components/formulaires-compte";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mon compte" };

/** Le compte de la personne connectée : identité, mot de passe, codes de secours. */
export default async function ComptePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  await connectDb();
  const u = await UtilisateurModel.findById(session.user.id)
    .select("nom email roles motDePasseModifieLe codesSecoursGeneresLe +codesSecours")
    .lean();
  if (!u) redirect("/login");

  const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });
  const libelleRole = new Map(rolesAttribuables().map((r) => [r.code, r.libelle]));
  const restants = ((u.codesSecours ?? []) as { utiliseLe?: Date | null }[]).filter((c) => !c.utiliseLe).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Mon compte" meta={u.email} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Mot de passe</CardTitle>
            <p className="text-xs text-muted-foreground">
              {u.motDePasseModifieLe
                ? `Modifié le ${df.format(new Date(u.motDePasseModifieLe))}`
                : "Jamais modifié depuis la remise du compte"}
            </p>
          </CardHeader>
          <CardContent>
            <FormulaireMotDePasse />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                Codes de secours
                <Aide texte="Sans e-mail ni service extérieur, ce sont eux qui permettent de retrouver l'accès en cas d'oubli : « Mot de passe oublié ? » sur l'écran de connexion. Gardez-les hors de l'application (papier, gestionnaire de mots de passe)." />
              </CardTitle>
              {u.codesSecoursGeneresLe ? (
                <p className="text-xs text-muted-foreground">
                  Générés le {df.format(new Date(u.codesSecoursGeneresLe))}
                </p>
              ) : null}
            </CardHeader>
            <CardContent>
              <FormulaireCodesSecours restants={restants} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Identité</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Nom</dt>
                  <dd className="text-right font-medium">{u.nom}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">E-mail</dt>
                  <dd className="truncate text-right">{u.email}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Rôles</dt>
                  <dd className="text-right">{(u.roles ?? []).map((r: string) => libelleRole.get(r) ?? r).join(", ")}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
