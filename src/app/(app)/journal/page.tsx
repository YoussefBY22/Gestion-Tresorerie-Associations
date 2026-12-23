import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/modules/core/rbac";
import { connectDb } from "@/lib/db";
import { JournalActiviteModel } from "@/modules/core/models";
import { PageHeader } from "@/components/ui/page-header";
import { AlerteDb } from "@/components/ui/alerte-db";
import { libelleAction, libelleEntite } from "@/modules/core/services/libelles-journal";
import {
  TableauJournal,
  type LigneJournal,
} from "@/modules/core/components/tableau-journal";

export const dynamic = "force-dynamic";

const df = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});

export default async function JournalPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!can(session.user.roles, "journal", "lire")) redirect("/");

  let entrees:
    | {
        _id: unknown;
        horodatage: Date;
        email: string;
        action: string;
        entite: string;
        details?: string | null;
      }[]
    | undefined = undefined;
  let erreurDb: string | undefined;
  try {
    await connectDb();
    entrees = await JournalActiviteModel.find()
      .sort({ horodatage: -1 })
      .limit(200)
      .lean();
  } catch (err) {
    erreurDb = err instanceof Error ? err.message : String(err);
  }

  const lignes: LigneJournal[] = (entrees ?? []).map((e) => ({
    id: String(e._id),
    horodatage: df.format(new Date(e.horodatage)),
    horodatageISO: new Date(e.horodatage).toISOString(),
    qui: e.email,
    action: libelleAction(e.action),
    actionCode: e.action,
    objet: libelleEntite(e.entite),
    details: e.details ?? "",
  }));

  return (
    <div>
      <PageHeader
        title="Journal d'activité"
        meta="200 dernières entrées"
        aide="Chaque action est enregistrée et ne peut être ni modifiée ni supprimée."
      />

      {erreurDb ? <AlerteDb erreur={erreurDb} /> : <TableauJournal lignes={lignes} />}
    </div>
  );
}
