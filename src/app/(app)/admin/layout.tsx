import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";

/**
 * Zone /admin : réservée à la permission administration:lire.
 * Les onglets vivent sous le titre de chaque page (voir ONGLETS_ADMIN), comme
 * dans les autres espaces : au-dessus du titre, ils se lisaient avant lui.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "administration", "lire")) redirect("/");

  return <>{children}</>;
}
