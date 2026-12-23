import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { aPermission } from "@/lib/autorisation";
import { MandatModel } from "@/modules/core/models";
import { DeclarationMensuelleModel } from "@/modules/tresorerie/models";
import { lireFichier } from "@/modules/documents/services/stockage";

/** Quittance de dépôt d'une déclaration (PDF), pour qui peut lire la trésorerie. */
export async function GET(_req: Request, { params }: { params: Promise<{ mois: string }> }) {
  if (!(await aPermission("tresorerie", "lire"))) {
    return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  }
  const { mois } = await params;
  if (!/^\d{4}-\d{2}$/.test(mois)) {
    return NextResponse.json({ erreur: "Quittance introuvable." }, { status: 404 });
  }
  await connectDb();
  const mandat = await MandatModel.findOne({ statut: "ACTIF" }).select("_id").lean();
  if (!mandat) return NextResponse.json({ erreur: "Aucun exercice actif." }, { status: 404 });
  const declaration = await DeclarationMensuelleModel.findOne({ mandat: mandat._id, mois })
    .select("quittanceFichierId")
    .lean();
  if (!declaration?.quittanceFichierId) {
    return NextResponse.json({ erreur: "Quittance introuvable." }, { status: 404 });
  }
  const contenu = await lireFichier(declaration.quittanceFichierId as Types.ObjectId);
  return new NextResponse(new Uint8Array(contenu), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="quittance-${mois}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
