import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { MandatModel } from "@/modules/core/models";
import { DonModel, FluxTresorerieModel, VeilleArticleModel } from "@/modules/tresorerie/models";
import { getParametre } from "@/modules/core/services/parametrage";
import { codeTVADuMatricule } from "@/modules/tresorerie/services/fiscal";
import { fichesApplicables } from "@/modules/tresorerie/services/veille";
import { marquerVeilleLue } from "@/modules/tresorerie/actions/veille";
import { ActualisationVeille } from "@/modules/tresorerie/components/actualisation-veille";
import { PageHeader } from "@/components/ui/page-header";
import { AlerteDb } from "@/components/ui/alerte-db";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** Sources officielles, à consulter directement. */
const SOURCES = [
  { libelle: "Journal officiel (IORT)", url: "http://www.iort.gov.tn/" },
  { libelle: "Ministère des Finances — avis et communiqués", url: "https://www.finances.gov.tn/fr/avis-et-communiques" },
  { libelle: "TTN — facture électronique", url: "https://www.tradenet.com.tn/" },
  { libelle: "INPDP — données personnelles", url: "https://www.inpdp.nat.tn/" },
];

export default async function VeillePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "tresorerie", "lire")) redirect("/");
  const peutMarquer = true;

  let erreurDb: string | undefined;
  let fiches: ReturnType<typeof fichesApplicables> = [];
  let articles: { id: string; titre: string; url: string; source: string; publieLe: Date | null; resume: string; motsCles: string[]; lu: boolean }[] = [];
  try {
    await connectDb();
    const mandat = await MandatModel.findOne({ statut: "ACTIF" }).select("_id").lean();
    const [matricule, nbDons, encaisse, bruts] = await Promise.all([
      getParametre<string>("general.matriculeFiscal").catch(() => ""),
      mandat ? DonModel.countDocuments({ mandat: mandat._id }) : 0,
      mandat
        ? FluxTresorerieModel.aggregate<{ total: number }>([
            { $match: { mandat: mandat._id, type: "ENCAISSEMENT" } },
            { $group: { _id: null, total: { $sum: "$montant" } } },
          ])
        : [],
      VeilleArticleModel.find({}).sort({ lu: 1, publieLe: -1, createdAt: -1 }).limit(60).lean(),
    ]);
    fiches = fichesApplicables({
      codeTVA: codeTVADuMatricule(matricule),
      recoitDesDons: nbDons > 0,
      ressourcesAnnuelles: encaisse[0]?.total ?? 0,
    });
    articles = bruts.map((a) => ({
      id: String(a._id),
      titre: a.titre,
      url: a.url,
      source: a.source,
      publieLe: a.publieLe ?? null,
      resume: a.resume ?? "",
      motsCles: a.motsCles ?? [],
      lu: Boolean(a.lu),
    }));
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }
  const nonLus = articles.filter((a) => !a.lu).length;

  return (
    <div>
      <PageHeader
        title="Veille juridique"
        aide="Les textes qui s'appliquent à votre association, et les nouveautés repérées dans la presse économique. Résumés tirés des articles, jamais inventés : lisez la source avant d'agir."
        meta={nonLus ? `${nonLus} nouveauté${nonLus > 1 ? "s" : ""}` : "À jour"}
        actions={<ActualisationVeille />}
      />
      {erreurDb ? <AlerteDb erreur={erreurDb} /> : null}

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold">Ce qui s&apos;applique à votre association</h2>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {fiches.map((f) => (
            <li key={f.id} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">
                {f.importance === "obligation" ? "Obligation" : "À savoir"} · {f.texte}
              </p>
              <h3 className="mt-1 text-sm font-semibold">{f.titre}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed">{f.resume}</p>
              <p className="mt-2 text-xs text-muted-foreground">{f.pourquoi}</p>
              {f.action ? <p className="mt-2 text-xs font-medium text-primary">{f.action}</p> : null}
              {f.liens.length ? (
                <p className="mt-2 flex flex-wrap gap-3 text-xs">
                  {f.liens.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      {l.libelle} <ExternalLink size={11} aria-hidden />
                    </a>
                  ))}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Nouveautés repérées</h2>
          {peutMarquer && nonLus > 1 ? (
            <form action={marquerVeilleLue}>
              <input type="hidden" name="id" value="tout" />
              <button type="submit" className="text-xs text-muted-foreground hover:text-foreground">
                Tout marquer comme lu
              </button>
            </form>
          ) : null}
        </div>
        {articles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Aucune nouveauté pour l&apos;instant. Les flux sont relus toutes les 6 heures.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {articles.map((a) => (
              <li key={a.id} className={`p-4 ${a.lu ? "opacity-70" : ""}`}>
                <div className="flex items-start gap-3">
                  {!a.lu ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Nouveau" /> : null}
                  <div className="min-w-0 flex-1">
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:underline">
                      {a.titre}
                    </a>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {a.source}
                      {a.publieLe ? ` · ${df.format(a.publieLe)}` : ""}
                      {a.motsCles.length ? ` · ${a.motsCles.join(", ")}` : ""}
                    </p>
                    {a.resume ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{a.resume}</p> : null}
                  </div>
                  {!a.lu ? (
                    <form action={marquerVeilleLue}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" className="whitespace-nowrap text-xs text-muted-foreground hover:text-foreground">
                        Lu
                      </button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Sources officielles</h2>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {SOURCES.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              {s.libelle} <ExternalLink size={11} aria-hidden />
            </a>
          ))}
        </p>
      </section>
    </div>
  );
}
