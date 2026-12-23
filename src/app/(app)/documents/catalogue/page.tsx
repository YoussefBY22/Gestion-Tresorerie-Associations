import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { exigerModuleActif } from "@/lib/autorisation";
import {
  CATALOGUE_DOCUMENTS,
  MODELES_DISPONIBLES,
} from "@/modules/documents/catalogue";
import {
  LIBELLES_CATEGORIE_DOCUMENT,
  type CategorieDocument,
} from "@/modules/documents/constantes";
import { NavDocuments } from "@/modules/documents/components/nav-documents";
import { PageHeader } from "@/components/ui/page-header";
import { formaterReference } from "@/modules/documents/services/numerotation";

export const dynamic = "force-dynamic";

/**
 * Le catalogue est aussi la feuille de route de la sortie du drive : chaque
 * modèle annoncé indique ce qu'il remplacera concrètement.
 */
function exempleReference(format: string, code: string): string {
  try {
    return formaterReference(format, { sequence: 1, mandat: "2026-2027", code });
  } catch {
    return format;
  }
}

export default async function CatalogueDocumentsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "documents", "lire")) redirect("/");
  await exigerModuleActif("documents");

  const parCategorie = new Map<CategorieDocument, typeof CATALOGUE_DOCUMENTS>();
  for (const modele of CATALOGUE_DOCUMENTS) {
    const liste = parCategorie.get(modele.categorie) ?? [];
    liste.push(modele);
    parCategorie.set(modele.categorie, liste);
  }

  return (
    <div>
      <PageHeader
        title="Catalogue des modèles"
        meta={`${MODELES_DISPONIBLES.length} disponibles`}
        aide="Un modèle fixe la mise en page, la numérotation et qui peut l'émettre."
      />
      <NavDocuments />

      <div className="space-y-6">
        {Array.from(parCategorie.entries()).map(([categorie, modeles]) => (
          <section key={categorie}>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">
              {LIBELLES_CATEGORIE_DOCUMENT[categorie]} · {modeles.length}
            </h2>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {modeles.map((m) => (
                <li key={m.code} className="flex items-center gap-4 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {m.libelle}
                      {!m.disponible ? (
                        <span className="text-xs font-normal text-muted-foreground">à venir</span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground" title={m.description}>
                      {m.description}
                    </p>
                  </div>
                  {/* Un exemple de référence plutôt que le gabarit brut à accolades. */}
                  <span
                    className="shrink-0 font-mono text-xs text-muted-foreground"
                    title={`Gabarit : ${m.formatReference}`}
                  >
                    {exempleReference(m.formatReference, m.code)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
