import { PageHeader } from "@/components/ui/page-header";
import { Aide } from "@/components/ui/aide";
import { can } from "@/modules/core/rbac";
import { EditeurCouleurs } from "@/modules/core/components/editeur-couleurs";
import {
  COULEUR_PRIMAIRE_DEFAUT,
  COULEUR_SECONDAIRE_DEFAUT,
  couleurValide,
} from "@/modules/core/apparence";
import { Onglets, ONGLETS_ADMIN } from "@/components/ui/onglets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exigerPermission } from "@/lib/autorisation";
import {
  listerModulesAvecEtat,
  listerParametres,
} from "@/modules/core/services/parametrage";
import {
  basculerModule,
  enregistrerParametre,
  reinitialiserParametre,
} from "@/modules/core/actions/parametrage";

export const dynamic = "force-dynamic";

export const metadata = { title: "Paramétrage" };

const LIBELLES_CATEGORIE: Record<string, string> = {
  GENERAL: "Identité de la structure",
  APPARENCE: "Apparence",
  INTEGRATIONS: "Intégrations externes",
  METIER: "Règles métier",
};

const DESCRIPTIONS_CATEGORIE: Record<string, string> = {
  GENERAL:
    "Repris dans l'en-tête de l'application, les exports et les documents générés.",
  APPARENCE:
    "Thème appliqué par défaut. Chaque membre peut choisir le sien depuis la barre latérale, sauf si vous verrouillez.",
};

export default async function ParametragePage() {
  const session = await exigerPermission("administration", "lire");
  const peutEcrire = can(session.user.roles, "administration", "ecrire");

  const [modules, parametres] = await Promise.all([
    listerModulesAvecEtat(),
    listerParametres(),
  ]);

  const modulesDesactivables = modules.filter((m) => m.desactivable);
  const modulesSocles = modules.filter((m) => !m.desactivable);
  const nbActifs = modulesDesactivables.filter((m) => m.actif).length;

  const parCategorie = ["GENERAL", "APPARENCE", "INTEGRATIONS", "METIER"].map(
    (cat) => ({
      cat,
      // Les deux couleurs ont leur éditeur dédié, en tête de l'apparence.
      items: parametres.filter(
        (p) =>
          p.categorie === cat &&
          p.cle !== "apparence.couleurPrimaire" &&
          p.cle !== "apparence.couleurSecondaire"
      ),
    })
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramétrage"
        aide="Un module désactivé disparaît de la navigation et devient inaccessible, même par son adresse."
      />
      <Onglets onglets={ONGLETS_ADMIN} />

      {/* ---------------------------------------------------------------- */}
      {/* Modules                                                           */}
      {/* ---------------------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Modules
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              {nbActifs} / {modulesDesactivables.length} actifs
            </span>
            <Aide
              texte={`Désactiver un module conserve toutes ses données : c'est un masquage réversible, jamais une suppression. Toujours actifs : ${modulesSocles
                .map((m) => m.libelle)
                .join(", ")}.`}
            />
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            {modulesDesactivables.map((m) => {
              const livre = Boolean(m.href);
              return (
                <li
                  key={m.code}
                  className="flex flex-wrap items-start gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 font-medium">
                      {m.libelle}
                      {m.description ? <Aide texte={m.description} /> : null}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`text-xs ${m.actif ? "text-success" : "text-muted-foreground"}`}>
                      {m.actif ? "Actif" : "Inactif"}
                    </span>
                    {livre ? (
                      <form action={basculerModule.bind(null, m.code, !m.actif)}>
                        <Button type="submit" size="sm" variant="outline">
                          {m.actif ? "Désactiver" : "Activer"}
                        </Button>
                      </form>
                    ) : (
                      <Badge variant="outline">
                        Non livré{m.sprint ? ` · ${m.sprint}` : ""}
                      </Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- */}
      {/* Paramètres par catégorie                                          */}
      {/* ---------------------------------------------------------------- */}
      {parCategorie.map(({ cat, items }) =>
        items.length === 0 ? null : (
          <Card key={cat}>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                {LIBELLES_CATEGORIE[cat] ?? cat}
                {DESCRIPTIONS_CATEGORIE[cat] ? <Aide texte={DESCRIPTIONS_CATEGORIE[cat]} /> : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {cat === "APPARENCE" ? (
                <div className="mb-4 border-b border-border pb-5">
                  <EditeurCouleurs
                    primaire={
                      couleurValide(parametres.find((p) => p.cle === "apparence.couleurPrimaire")?.valeur) ??
                      COULEUR_PRIMAIRE_DEFAUT
                    }
                    secondaire={
                      couleurValide(parametres.find((p) => p.cle === "apparence.couleurSecondaire")?.valeur) ??
                      COULEUR_SECONDAIRE_DEFAUT
                    }
                    peutEcrire={peutEcrire}
                  />
                </div>
              ) : null}
              <ul className="divide-y divide-border">
                {items.map((p) => (
                  <li key={p.cle} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium">
                          {p.libelle}
                          {p.description ? <Aide texte={p.description} /> : null}
                        </p>
                        {p.surcharge ? (
                          <p className="text-xs text-muted-foreground">Personnalisé</p>
                        ) : null}
                      </div>

                      {/* Sur téléphone, le champ prend la ligne entière sous son libellé. */}
                      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
                        <form
                          action={enregistrerParametre}
                          className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none"
                        >
                          <input type="hidden" name="cle" value={p.cle} />

                          {p.type === "BOOLEEN" ? (
                            <>
                              <input
                                type="hidden"
                                name="valeur"
                                value={p.valeur === true ? "false" : "true"}
                              />
                              <Button type="submit" size="sm" variant="outline">
                                {p.valeur === true
                                  ? "Désactiver"
                                  : "Activer"}
                              </Button>
                            </>
                          ) : p.options ? (
                            <>
                              <select
                                name="valeur"
                                defaultValue={String(p.valeur ?? "")}
                                className="h-8 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-sm sm:flex-none"
                                aria-label={p.libelle}
                              >
                                {p.options.map((o) => (
                                  <option key={o.valeur} value={o.valeur}>
                                    {o.libelle}
                                  </option>
                                ))}
                              </select>
                              <Button type="submit" size="sm" variant="outline">
                                Enregistrer
                              </Button>
                            </>
                          ) : (
                            <>
                              <Input
                                name="valeur"
                                type={p.type === "NOMBRE" ? "number" : "text"}
                                defaultValue={String(p.valeur ?? "")}
                                className="h-8 min-w-0 flex-1 sm:w-64 sm:flex-none"
                                aria-label={p.libelle}
                              />
                              <Button type="submit" size="sm" variant="outline">
                                Enregistrer
                              </Button>
                            </>
                          )}
                        </form>

                        {p.surcharge ? (
                          <form action={reinitialiserParametre.bind(null, p.cle)}>
                            <Button type="submit" size="sm" variant="ghost">
                              Réinitialiser
                            </Button>
                          </form>
                        ) : null}
                      </div>
                    </div>

                    {p.type === "BOOLEEN" ? (
                      <p className="mt-1 text-sm">
                        État actuel :{" "}
                        {p.valeur === true ? (
                          <span className="text-success">activé</span>
                        ) : (
                          <span className="text-muted-foreground">désactivé</span>
                        )}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
