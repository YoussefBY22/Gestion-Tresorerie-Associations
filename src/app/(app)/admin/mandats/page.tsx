import { connectDb } from "@/lib/db";
import { MandatModel } from "@/modules/core/models";
import { creerMandat, activerMandat } from "@/modules/core/actions/admin";
import { dateISO, mandatCourant, mandatSuivant } from "@/modules/core/services/mandat";
import { PageHeader } from "@/components/ui/page-header";
import { Onglets, ONGLETS_ADMIN } from "@/components/ui/onglets";
import { BoutonPanneau } from "@/components/ui/bouton-panneau";
import { Champ } from "@/components/ui/champ";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlerteDb } from "@/components/ui/alerte-db";
import { FormulaireAction } from "@/components/ui/formulaire-action";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export default async function MandatsPage() {
  let mandats:
    | { _id: unknown; annee: string; debut: Date; fin: Date; statut: string }[]
    | undefined = undefined;
  let erreurDb: string | undefined;
  try {
    await connectDb();
    mandats = await MandatModel.find().sort({ debut: -1 }).lean();
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  // Suggestion du prochain mandat, calculée — jamais à retenir ni à
  // retaper chaque année. L'exercice proposé suit la convention définie
   // par MOIS_DEBUT_EXERCICE (par défaut : 1er juillet → 30 juin).
  const dernier = mandats?.[0];
  const suggestion = dernier ? mandatSuivant(dernier.annee) : null;
  const propose = suggestion ?? mandatCourant();

  return (
    <div>
      <PageHeader
        title="Exercices"
        meta={`${mandats?.length ?? 0} exercice${(mandats?.length ?? 0) > 1 ? "s" : ""}`}
        aide="Un seul exercice actif à la fois. Archiver un exercice ne supprime rien."
        actions={
          <BoutonPanneau libelle="Nouvel exercice" ancre="nouveau">
            <FormulaireAction action={creerMandat} className="space-y-4">
              <Champ libelle="Intitulé" aide="Deux années séparées par un tiret, par exemple 2027-2028.">
                <Input name="annee" required pattern="\d{4}-\d{4}" defaultValue={propose.annee} className="font-mono" />
              </Champ>
              <div className="grid grid-cols-2 gap-3">
                <Champ libelle="Début" aide="Suggéré selon la convention de la structure (1er juillet → 30 juin), modifiable si cet exercice fait exception.">
                  <Input name="debut" type="date" required defaultValue={dateISO(propose.debut)} />
                </Champ>
                <Champ libelle="Fin">
                  <Input name="fin" type="date" required defaultValue={dateISO(propose.fin)} />
                </Champ>
              </div>
              <Button type="submit" className="w-full" title="L'exercice est créé archivé : activez-le ensuite depuis la liste.">
                Créer l&apos;exercice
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
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="h-9 bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-4 font-medium">Exercice</th>
                <th className="px-3 font-medium">Période</th>
                <th className="px-3 font-medium">Statut</th>
                <th className="px-3 font-medium">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {mandats?.map((m) => (
                <tr key={String(m._id)} className="h-11 border-t border-border/70">
                  <td className="px-4 font-medium">{m.annee}</td>
                  <td className="whitespace-nowrap px-3 text-[13px] text-muted-foreground tabular-nums">
                    {df.format(new Date(m.debut))} → {df.format(new Date(m.fin))}
                  </td>
                  <td className="px-3 text-xs">
                    {m.statut === "ACTIF" ? (
                      <span className="text-success">Actif</span>
                    ) : (
                      <span className="text-muted-foreground" title="Consultable, plus modifiable">
                        Archivé
                      </span>
                    )}
                  </td>
                  <td className="px-3 text-right">
                    {m.statut !== "ACTIF" ? (
                      <FormulaireAction
                        action={activerMandat}
                        confirmation={`Rendre l'exercice ${m.annee} actif ? Les nouvelles écritures lui seront rattachées, et l'exercice actuellement actif passera en lecture seule.`}
                      >
                        <input type="hidden" name="id" value={String(m._id)} />
                        <Button variant="outline" size="sm" type="submit" className="h-7 text-xs">
                          Activer
                        </Button>
                      </FormulaireAction>
                    ) : null}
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
