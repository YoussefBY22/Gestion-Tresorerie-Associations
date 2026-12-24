import { redirect } from "next/navigation";
import { PaletteCommandes } from "@/components/layout/palette-commandes";
import { auth } from "@/auth";
import { connectDb } from "@/lib/db";
import { VisiteGuidee } from "@/modules/core/components/visite-guidee";
import { Assistant } from "@/modules/tresorerie/components/assistant";
import { Sidebar } from "@/components/layout/sidebar";
import { NotificationModel } from "@/modules/core/models";
import { construireNavigation } from "@/modules/core/services/navigation";
import { getParametre } from "@/modules/core/services/parametrage";
import { resoudreTheme } from "@/modules/core/services/theme";

/**
 * Layout protégé : vérification de session côté serveur (le proxy.ts ne fait
 * qu'une redirection de confort sur présence de cookie).
 *
 * La navigation est construite ici : elle dépend du paramétrage (modules
 * actifs) et des rôles — donc du serveur, pas d'une liste figée côté client.
 *
 * Plus de barre haute : le compte, les notifications et le thème vivent dans
 * le pied de la barre latérale. La page entière est rendue au contenu.
 */
async function compterNonLues(utilisateurId: string | undefined): Promise<number> {
  if (!utilisateurId) return 0;
  try {
    await connectDb();
    return await NotificationModel.countDocuments({
      destinataire: utilisateurId,
      lue: false,
    });
  } catch {
    // Base indisponible : cloche sans compteur, l'application reste utilisable.
    return 0;
  }
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const [entrees, nomStructure, slogan, nonLues, { theme, verrouille }] =
    await Promise.all([
      construireNavigation(session.user.roles),
      getParametre<string>("general.nomStructure"),
      getParametre<string>("general.sloganStructure"),
      compterNonLues(session.user.id),
      resoudreTheme(),
    ]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar
        entrees={entrees}
        nomStructure={nomStructure}
        slogan={slogan}
        utilisateur={{ nom: session.user.name, email: session.user.email }}
        nonLues={nonLues}
        theme={theme}
        themeVerrouille={verrouille}
      />
      <main className="min-w-0 flex-1 overflow-y-auto px-4 pb-6 pt-16 sm:px-6 lg:px-8 lg:py-7">
        {/* Une seule largeur pour toutes les pages : chacune avait la sienne
            (3xl, 5xl, 6xl, 7xl), et le contenu sautait d'une page à l'autre. */}
        <div className="mx-auto max-w-screen-2xl">{children}</div>
      </main>
      <VisiteGuidee />
      <PaletteCommandes entrees={entrees} />
      <Assistant />
    </div>
  );
}
