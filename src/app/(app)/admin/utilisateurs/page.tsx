import { connectDb } from "@/lib/db";
import { UtilisateurModel } from "@/modules/core/models";
import { rolesAttribuables } from "@/modules/core/rbac";
import {
  creerUtilisateur,
  basculerActifUtilisateur,
  majRolesUtilisateur,
  definirMotDePasse,
} from "@/modules/core/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Onglets, ONGLETS_ADMIN } from "@/components/ui/onglets";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ } from "@/components/ui/champ";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { FormulaireAction } from "@/components/ui/formulaire-action";

export const dynamic = "force-dynamic";

/**
 * Comptes d'accès.
 *
 * Trois gestes, et pas un de plus : ouvrir un accès, le retirer, changer ce
 * qu'une personne peut faire. Le bureau d'une association change tous les
 * ans ; cet écran doit se comprendre sans mode d'emploi.
 *
 * Un compte n'est jamais supprimé, seulement désactivé : le journal
 * d'activité doit continuer de nommer l'auteur d'une écriture longtemps
 * après son départ, sinon la piste d'audit devient anonyme.
 */
export default async function UtilisateursPage() {
  let utilisateurs:
    | {
        _id: unknown;
        nom: string;
        email: string;
        roles: string[];
        actif: boolean;
        dernierAcces?: Date | null;
      }[]
    | undefined = undefined;
  let erreurDb: string | undefined;
  try {
    await connectDb();
    utilisateurs = await UtilisateurModel.find().sort({ createdAt: -1 }).lean();
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const roles = rolesAttribuables();
  const libelleRole = new Map(roles.map((r) => [r.code, r.libelle]));
  const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

  return (
    <div>
      <PageHeader
        title="Comptes"
        meta={`${utilisateurs?.length ?? 0} compte${(utilisateurs?.length ?? 0) > 1 ? "s" : ""}`}
        aide="Seuls les comptes actifs peuvent se connecter."
        actions={
          <BoutonPanneau libelle="Nouveau compte" ancre="nouveau">
            <FormulaireAction action={creerUtilisateur} className="space-y-4">
              <Champ libelle="Nom complet">
                <Input name="nom" required minLength={2} />
              </Champ>
              <Champ libelle="E-mail">
                <Input name="email" type="email" required placeholder="prenom.nom@exemple.org" />
              </Champ>
              <Champ
                libelle="Mot de passe provisoire"
                aide="12 caractères au moins. Transmettez-le par un autre canal que l'application et demandez à la personne de le changer : il n'est stocké que haché, personne ne peut le relire ici."
              >
                <Input name="motDePasse" type="password" required minLength={12} />
              </Champ>
              <fieldset className="space-y-1.5">
                <legend className="text-[13px] font-medium">Rôles</legend>
                <div className="space-y-2 rounded-md border border-border p-3">
                  {roles.map((r) => (
                    <label key={r.code} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="roles"
                        value={r.code}
                        defaultChecked={r.code === "LECTEUR"}
                        className="mt-0.5 accent-primary"
                      />
                      <span>
                        {r.libelle}
                        <span className="block text-xs text-muted-foreground">{r.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" className="w-full">
                Créer le compte
              </Button>
            </FormulaireAction>
          </BoutonPanneau>
        }
      />
      <Onglets onglets={ONGLETS_ADMIN} />

      {erreurDb ? (
        <AlerteDb erreur={erreurDb} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="h-9 bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-4 font-medium">Nom</th>
                <th className="px-3 font-medium">Rôles</th>
                <th className="px-3 font-medium">Dernier accès</th>
                <th className="px-3 font-medium">Statut</th>
                <th className="px-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {utilisateurs?.map((u) => (
                <tr key={String(u._id)} className="border-t border-border/70 align-top">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{u.nom}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </td>
                  <td className="px-3 py-2.5 text-[13px]">
                    {u.roles.map((r: string) => libelleRole.get(r) ?? r).join(", ")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-muted-foreground tabular-nums">
                    {u.dernierAcces ? df.format(new Date(u.dernierAcces)) : "Jamais"}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {u.actif ? (
                      <span className="text-success">Actif</span>
                    ) : (
                      <span className="text-danger">Désactivé</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-start justify-end gap-x-3 gap-y-1">
                      <details className="text-right">
                        <summary className="cursor-pointer list-none text-xs text-muted-foreground hover:text-foreground">
                          Rôles
                        </summary>
                        <FormulaireAction action={majRolesUtilisateur} className="mt-2 space-y-1 text-left">
                          <input type="hidden" name="id" value={String(u._id)} />
                          {roles.map((r) => (
                            <label key={r.code} className="flex items-start gap-2 text-xs" title={r.description}>
                              <input
                                type="checkbox"
                                name="roles"
                                value={r.code}
                                defaultChecked={u.roles.includes(r.code)}
                                className="mt-0.5 accent-primary"
                              />
                              <span>{r.libelle}</span>
                            </label>
                          ))}
                          <Button size="sm" type="submit" variant="outline" className="mt-1 h-7 text-xs">
                            Enregistrer
                          </Button>
                        </FormulaireAction>
                      </details>
                      <details className="text-right">
                        <summary className="cursor-pointer list-none text-xs text-muted-foreground hover:text-foreground">
                          Mot de passe
                        </summary>
                        <FormulaireAction action={definirMotDePasse} className="mt-2 flex gap-1">
                          <input type="hidden" name="id" value={String(u._id)} />
                          <Input
                            name="motDePasse"
                            type="password"
                            minLength={12}
                            required
                            placeholder="12 caractères min."
                            aria-label={`Nouveau mot de passe de ${u.nom}`}
                            className="h-8 w-40 text-xs"
                          />
                          <Button size="sm" type="submit" variant="outline" className="h-8 text-xs">
                            OK
                          </Button>
                        </FormulaireAction>
                      </details>
                      <FormulaireAction
                        action={basculerActifUtilisateur}
                        confirmation={
                          u.actif
                            ? "Retirer l'accès de " + u.email + " ? Ses écritures restent au journal."
                            : "Rendre l'accès à " + u.email + " ?"
                        }
                      >
                        <input type="hidden" name="id" value={String(u._id)} />
                        <button
                          type="submit"
                          className={`text-xs ${u.actif ? "text-danger" : "text-primary"} hover:underline`}
                        >
                          {u.actif ? "Désactiver" : "Réactiver"}
                        </button>
                      </FormulaireAction>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
